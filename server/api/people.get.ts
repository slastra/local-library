import { listPeople } from '../utils/people'

export default defineEventHandler(() => ({ people: listPeople() }))
