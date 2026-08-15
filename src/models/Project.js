export function createProject(thought) {
return {
id: crypto.randomUUID(),

title: thought.title,

description: thought.description,

status: 'todo',

progress: 0,

tasks: [],

createdAt: new Date().toISOString(),
}
}