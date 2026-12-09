// Facts the browser observed about answers it requested in this session
// (round-trip time, which collections were in scope). The server does not
// store these, so older answers simply don't have them.
export const answerMeta = new Map()
