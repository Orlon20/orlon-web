import { toast } from "@/components/ui/toast"
import {
  Attachment,
  checkFileUploadLimit,
  processFiles,
} from "@/lib/file-handling"
import { isPastedTextFile, prepareOrlonAttachments } from "@/lib/orlon/attachments"
import { isSupabaseEnabled } from "@/lib/supabase/config"
import { useCallback, useState } from "react"

export const useFileUpload = () => {
  const [files, setFiles] = useState<File[]>([])

  const handleFileUploads = async (
    uid: string,
    chatId: string
  ): Promise<Attachment[] | null> => {
    if (files.length === 0) return []

    try {
      await checkFileUploadLimit(uid)
    } catch (err: unknown) {
      const error = err as { code?: string; message?: string }
      if (error.code === "DAILY_FILE_LIMIT_REACHED") {
        toast({
          title: error.message || "Daily file limit reached",
          status: "error",
        })
        return null
      }
    }

    try {
      const local = isSupabaseEnabled ? files.filter(isPastedTextFile) : files
      const uploaded = isSupabaseEnabled ? files.filter((file) => !isPastedTextFile(file)) : []
      const attachments: Attachment[] = []
      if (local.length > 0) {
        const prepared = await prepareOrlonAttachments(local)
        const { errors } = prepared

        if (errors.length > 0) {
          toast({
            title:
              errors.length === 1
                ? errors[0]
                : "Some files couldn't be attached",
            description:
              errors.length > 1
                ? errors
                    .slice(1)
                    .map((error) => error.replace(/^[^:]+:\s*/, ""))
                    .join(" ")
                : undefined,
            status: "error",
          })
        }

        attachments.push(...prepared.attachments)
      }
      if (uploaded.length > 0) {
        attachments.push(...await processFiles(uploaded, chatId, uid))
      }
      if (attachments.length === 0) return null
      setFiles([])
      return attachments
    } catch {
      toast({ title: "Failed to process files", status: "error" })
      return null
    }
  }

  const createOptimisticAttachments = (files: File[]) => {
    return files.map((file) => ({
      name: file.name,
      contentType: file.type,
      url: file.type.startsWith("image/") ? URL.createObjectURL(file) : "",
    }))
  }

  const cleanupOptimisticAttachments = (
    attachments?: Array<{ url?: string }>
  ) => {
    if (!attachments) return
    attachments.forEach((attachment) => {
      if (attachment.url?.startsWith("blob:")) {
        URL.revokeObjectURL(attachment.url)
      }
    })
  }

  const handleFileUpload = useCallback((newFiles: File[]) => {
    setFiles((prev) => [...prev, ...newFiles])
  }, [])

  const handleFileRemove = useCallback((file: File) => {
    setFiles((prev) => prev.filter((f) => f !== file))
  }, [])

  return {
    files,
    setFiles,
    handleFileUploads,
    createOptimisticAttachments,
    cleanupOptimisticAttachments,
    handleFileUpload,
    handleFileRemove,
  }
}
