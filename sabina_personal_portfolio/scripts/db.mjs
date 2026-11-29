// Databáze CMS pro skripty v scripts/ — valecms 2.0.0-beta.23+ (SQL přes getDb, žádný
// Supabase klient). Odpovědi mají tvar `{ data, error }` jako dřív, takže skripty
// hlásí chyby stejně. Importovat až po načtení .env.local (DATABASE_URL).

const { getDb, json } = await import('@c3studium/valecms/server/db.js')

export const db = getDb()

const attempt = async (run) => {
    try {
        return { data: await run(), error: null }
    } catch (error) {
        return { data: null, error }
    }
}

const COLUMNS = 'id, type, status, data, draft'

/** Všechny dokumenty (bez ohledu na typ). */
export const allDocuments = () => attempt(() => db.many(`select ${COLUMNS} from cms_document order by created_at, id`))

/** Dokumenty jednoho typu. */
export const documentsOfType = (type) =>
    attempt(() => db.many(`select ${COLUMNS} from cms_document where type = $1 order by created_at, id`, [type]))

/** Nový publikovaný dokument; `data.id` je jeho id. */
export const insertPublished = (type, data) =>
    attempt(() => db.one(`insert into cms_document (type, status, data, published_at) values ($1, 'published', $2, now()) returning id`, [type, json(data)]))

/** Přepsat publikované tělo dokumentu. */
export const updateData = (id, data) =>
    attempt(() => db.run('update cms_document set data = $1, updated_at = now() where id = $2', [json(data), id]))

/** Knihovna médií bez archivovaných souborů. */
export const activeMedia = () => attempt(() => db.many('select id, url, alt, width, height, path from cms_media where archived_at is null'))
