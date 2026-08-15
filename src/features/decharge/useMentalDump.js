import { useState } from 'react'
import { createProject } from '../../models/Project.js'
import { analyseMentalDump } from '../../services/mentalDumpService.js'
import * as projectRepository from '../../repositories/projectRepository.js'
import * as thoughtRepository from '../../repositories/thoughtRepository.js'
import * as thoughtStore from '../../stores/thoughtStore.js'

export default function useMentalDump() {
const [loading, setLoading] = useState(false)
const [results, setResults] = useState([])

async function analyse(thoughts) {
setLoading(true)

try {
const analysedThoughts = await analyseMentalDump(thoughts)

thoughtRepository.clear()
thoughtRepository.createMany(analysedThoughts)
thoughtStore.setThoughts(analysedThoughts)

setResults(analysedThoughts)
} catch (error) {
console.error('Erreur analyse décharge :', error)
} finally {
setLoading(false)
}
}

function transformToProject(id) {
setResults((current) =>
current.map((item) => {
if (item.id !== id) return item

const project = createProject(item)
projectRepository.create(project)

return {
...item,
transformed: true,
}
}),
)
}

function reset() {
thoughtRepository.clear()
thoughtStore.clearThoughts()

setResults([])
setLoading(false)
}

return {
analyse,
loading,
results,
transformToProject,
reset,
}
}