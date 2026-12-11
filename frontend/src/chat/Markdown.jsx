import { memo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Check, Copy } from 'lucide-react'

function CodeBlock({ className, children }) {
  const [copied, setCopied] = useState(false)
  const language = /language-([\w-]+)/.exec(className || '')?.[1]
  const text = String(children).replace(/\n$/, '')
  return (
    <div className="code">
      <div className="code-head">
        <span>{language || 'text'}</span>
        <button
          className="code-copy"
          onClick={async () => {
            try { await navigator.clipboard.writeText(text) } catch { /* clipboard blocked */ }
            setCopied(true)
            setTimeout(() => setCopied(false), 1400)
          }}
          aria-label="Copy code"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}{copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre><code>{text}</code></pre>
    </div>
  )
}

const components = {
  pre: ({ children }) => children,
  code: ({ className, children, node }) => {
    const block = node?.position && node.position.start.line !== node.position.end.line
    if (block || /language-/.test(className || '')) return <CodeBlock className={className}>{children}</CodeBlock>
    return <code className="inline-code">{children}</code>
  },
  table: ({ children }) => <div className="table-wrap" tabIndex={0}><table>{children}</table></div>,
  a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>,
}

// Models sometimes write <br> tags, which Markdown shows as text. Inside a
// table row they become a space; elsewhere a line break.
const BR = /<br\s*\/?>/gi
const tidyBreaks = (text) => String(text ?? '')
  .split('\n')
  .map((line) => (line.trimStart().startsWith('|') ? line.replace(BR, ' ') : line.replace(BR, '  \n')))
  .join('\n')

function Markdown({ children }) {
  return (
    <div className="md">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{tidyBreaks(children)}</ReactMarkdown>
    </div>
  )
}

export default memo(Markdown)
