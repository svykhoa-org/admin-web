// Same values as the API: forms validate records loaded from it against this.
export enum FileVisibility {
  PUBLIC = 'PUBLIC',
  PRIVATE = 'PRIVATE',
}

export interface FileResource {
  id: string
  originalName?: string
  fileName?: string
  mimeType?: string
  size?: number
  key?: string
  bucket?: string
  provider?: string
  visibility?: FileVisibility
  url?: string
  metadata?: Record<string, unknown>
}
