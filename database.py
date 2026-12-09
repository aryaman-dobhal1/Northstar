import os

from datetime import datetime

from sqlalchemy import (
    create_engine,
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    text,
)
from sqlalchemy.orm import declarative_base, sessionmaker
from pgvector.sqlalchemy import Vector


DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@localhost:5432/chatbot",
).strip()

# Hosting dashboards hand out URLs in several spellings (postgres://,
# postgresql+psycopg://). The image ships psycopg2, so use that driver.
for prefix in ("postgresql+psycopg://", "postgresql+psycopg2://", "postgresql://", "postgres://"):
    if DATABASE_URL.startswith(prefix):
        DATABASE_URL = "postgresql+psycopg2://" + DATABASE_URL[len(prefix):]
        break

EMBEDDING_DIMENSION = 384

# In demo mode the default collections start connected so a fresh database
# can answer questions about the bundled sample documents straight away.
DEMO_MODE = os.getenv("DEMO_MODE", "false").strip().lower() in ("1", "true", "yes")


engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
)


Base = declarative_base()


SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)


class Chat(Base):
    __tablename__ = "chats"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String)
    # Anonymous browser id. Null means the chat is visible to everyone
    # (the behaviour outside demo mode).
    visitor_id = Column(String, nullable=True, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True)
    chat_id = Column(Integer)
    role = Column(String)
    content = Column(Text)
    sources = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class Memory(Base):
    __tablename__ = "memories"

    id = Column(Integer, primary_key=True, index=True)
    key = Column(String, index=True)
    value = Column(String)
    visitor_id = Column(String, nullable=True, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class Source(Base):
    __tablename__ = "sources"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, nullable=False)
    slug = Column(String, unique=True, nullable=False)
    description = Column(Text, nullable=True)
    connected = Column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("false"),
    )
    created_at = Column(DateTime, default=datetime.utcnow)


class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    source_id = Column(
        Integer,
        ForeignKey("sources.id"),
        nullable=False,
        index=True,
    )
    filename = Column(String, nullable=False, index=True)
    file_type = Column(String, nullable=False)
    file_path = Column(String, nullable=False)
    current_version_id = Column(Integer, nullable=True)
    status = Column(String, default="processing", index=True)
    error = Column(Text, nullable=True)
    # Null means a shared document (sample content, or any document outside
    # demo mode). Otherwise the anonymous browser that uploaded it.
    visitor_id = Column(String, nullable=True, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)


class DocumentVersion(Base):
    __tablename__ = "document_versions"

    id = Column(Integer, primary_key=True, index=True)

    document_id = Column(
        Integer,
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    version_number = Column(Integer, nullable=False)
    content_hash = Column(String, nullable=False, index=True)
    status = Column(String, default="queued", index=True)
    total_units = Column(Integer, default=0)
    processed_units = Column(Integer, default=0)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)


class IngestionJob(Base):
    __tablename__ = "ingestion_jobs"

    id = Column(Integer, primary_key=True, index=True)

    document_id = Column(
        Integer,
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    version_id = Column(
        Integer,
        ForeignKey("document_versions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    status = Column(String, default="queued", index=True)
    current_unit = Column(Integer, default=0)
    total_units = Column(Integer, default=0)
    error = Column(Text, nullable=True)

    started_at = Column(DateTime, nullable=True)
    finished_at = Column(DateTime, nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow)


class DocumentChunk(Base):
    __tablename__ = "document_chunks"

    id = Column(Integer, primary_key=True, index=True)

    document_id = Column(
        Integer,
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    version_id = Column(
        Integer,
        ForeignKey("document_versions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    unit_index = Column(Integer, nullable=False, index=True)
    unit_hash = Column(String, nullable=False, index=True)
    chunk_index = Column(Integer, nullable=False)
    content_hash = Column(String, nullable=False, index=True)
    content = Column(Text, nullable=False)
    page_number = Column(Integer, nullable=True)

    embedding = Column(
        Vector(EMBEDDING_DIMENSION),
        nullable=False,
    )


# ============================================================
# PGVector
# ============================================================

with engine.begin() as connection:
    connection.execute(
        text("CREATE EXTENSION IF NOT EXISTS vector")
    )


# ============================================================
# Create tables
# ============================================================

Base.metadata.create_all(bind=engine)


# ============================================================
# Compatibility migrations
# ============================================================

with engine.begin() as connection:
    connection.execute(
        text(
            "ALTER TABLE sources "
            "ADD COLUMN IF NOT EXISTS connected "
            "BOOLEAN NOT NULL DEFAULT FALSE"
        )
    )


with engine.begin() as connection:
    connection.execute(
        text(
            "ALTER TABLE messages "
            "ADD COLUMN IF NOT EXISTS sources TEXT"
        )
    )


with engine.begin() as connection:
    for table in ("chats", "memories", "documents"):
        connection.execute(
            text(
                f"ALTER TABLE {table} "
                "ADD COLUMN IF NOT EXISTS visitor_id VARCHAR"
            )
        )
        connection.execute(
            text(
                f"CREATE INDEX IF NOT EXISTS ix_{table}_visitor_id "
                f"ON {table} (visitor_id)"
            )
        )


# ============================================================
# Seed default sources
# ============================================================

def seed_default_sources():
    db = SessionLocal()

    defaults = [
        (
            "Knowledge Documents",
            "knowledge-documents",
            "Guides, handbooks and general reference material.",
        ),
        (
            "Study Documents",
            "study-documents",
            "Study notes, course material and reading lists.",
        ),
        (
            "Reference Documents",
            "reference-documents",
            "Glossaries, manuals and specifications.",
        ),
    ]

    try:
        # Make sure all three default sources exist. Check BOTH name and
        # slug before inserting, because either may already exist.
        for name, slug, description in defaults:

            existing = (
                db.query(Source)
                .filter(
                    (Source.name == name)
                    | (Source.slug == slug)
                )
                .first()
            )

            if existing is None:
                db.add(
                    Source(
                        name=name,
                        slug=slug,
                        description=description,
                        connected=DEMO_MODE,
                    )
                )

        db.commit()

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


seed_default_sources()