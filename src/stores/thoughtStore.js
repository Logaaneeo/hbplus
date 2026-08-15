let thoughts = []

export function setThoughts(data) {
thoughts = [...data]
}

export function getThoughts() {
return thoughts
}

export function clearThoughts() {
thoughts = []
}