export function createThoughtEntry(text = '') {
return {
id: crypto.randomUUID(),
text,
createdAt: new Date().toISOString(),
}
}
