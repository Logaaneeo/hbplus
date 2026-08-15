const events = []

export function create(event) {
events.push(event)
return event
}

export function getAll() {
return [...events]
}

export function clear() {
events.length = 0
}