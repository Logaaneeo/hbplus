const projects = []

export function create(project) {
projects.push(project)
return project
}

export function getAll() {
return [...projects]
}

export function getById(id) {
return projects.find((project) => project.id === id)
}