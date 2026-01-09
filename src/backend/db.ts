import { PrismaClient } from '@prisma/client'
import * as path from 'path'
import { app } from 'electron'

const isDev = !app.isPackaged;
const dbPath = isDev
    ? path.join(process.cwd(), 'dev.db')
    : path.join(app.getPath('userData'), 'database.db');

const prisma = new PrismaClient({
    datasources: {
        db: {
            url: `file:${dbPath}`,
        },
    },
})

export default prisma
