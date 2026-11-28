import { toast } from "@/components/ui/toast"
import {
  Attachment,
  checkFileUploadLimit,
  processFiles,
} from "@/lib/file-handling"
import { prepareOrlonAttachments } from "@/lib/orlon/attachments"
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
      if (!isSupabaseEnabled) {
        const { attachments, errors } = await prepareOrlonAttachments(files)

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

        if (attachments.length === 0) return null

        setFiles([])
        return attachments
      }

      const processed = await processFiles(files, chatId, uid)
      setFiles([])
      return processed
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
