export function createPlanningEvent({ title, date, time, type = 'Focus' }) {
return {
id: crypto.randomUUID(),
title,
date,
time,
type,
createdAt: new Date().toISOString(),
}
}