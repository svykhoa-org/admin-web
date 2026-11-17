/**
 * The new upload a form holds. Kept by the form itself, so saving or discarding still works
 * after the task left the upload tray.
 */
export interface VideoSourcePick {
  taskId: string | null
  sourceId: string | null
  /** Every byte reached the video provider: the video can be saved with this source. */
  deliverable: boolean
}

export const EMPTY_VIDEO_SOURCE_PICK: VideoSourcePick = {
  taskId: null,
  sourceId: null,
  deliverable: false,
}
