const thoughts = []

export function create(thought) {
thoughts.push(thought)
return thought
}

export function createMany(list) {
list.forEach((thought) => thoughts.push(thought))
return [...list]
}

export function getAll() {
return [...thoughts]
}

export function clear() {
thoughts.length = 0
}