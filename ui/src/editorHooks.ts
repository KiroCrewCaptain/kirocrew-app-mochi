/**
 * Saves a new or unchanged pack at once, and asks first for a changed one.
 */
import { useState, useCallback } from 'react'

export function useSaveWithDialog(existingPack: { id: string } | undefined, isDirty: boolean) {
  const [showSaveDialog, setShowSaveDialog] = useState(false)

  const triggerSave = useCallback((doSave: (asNew: boolean) => void) => {
    if (existingPack && isDirty) {
      setShowSaveDialog(true)
    } else {
      doSave(false)
    }
  }, [existingPack, isDirty])

  const confirmOverwrite = useCallback((doSave: (asNew: boolean) => void) => {
    setShowSaveDialog(false)
    doSave(false)
  }, [])

  const confirmSaveNew = useCallback((doSave: (asNew: boolean) => void) => {
    setShowSaveDialog(false)
    doSave(true)
  }, [])

  const cancelDialog = useCallback(() => setShowSaveDialog(false), [])

  return { showSaveDialog, triggerSave, confirmOverwrite, confirmSaveNew, cancelDialog }
}
