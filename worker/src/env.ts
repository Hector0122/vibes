/** A title listened to one day, the way Veya takes it (veya_frontend, worker/src/lecturas.ts). */
export interface Avance {
  tipo: 'book' | 'podcast'
  ref: string
  titulo: string
  autor: string
  fecha: string
  segundos: number
  fraccion: number
  capitulo: string
  terminado: boolean
  leido: number
}

export interface Env {
  /** Veya's `Avances` class, by service binding: no key, nothing over the internet. */
  VEYA?: { dejar(app: 'vibes', avances: Avance[]): Promise<unknown> }
  BUCKET: R2Bucket
  DB: D1Database
  R2_BUCKET_NAME: string
  API_TOKEN?: string
  R2_ACCOUNT_ID?: string
  R2_ACCESS_KEY_ID?: string
  R2_SECRET_ACCESS_KEY?: string
}
