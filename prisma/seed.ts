import { db } from '../server/config.js'
import { createDemo } from '../server/services/demo.js'
try {
  if (!(await db.workspace.findUnique({ where: { id: 'demo-template' } }))) await createDemo(true)
  console.log('Demo workspace ready')
} finally {
  await db.$disconnect()
}
