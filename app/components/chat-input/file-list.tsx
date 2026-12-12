import { EASE_STANDARD } from "@/lib/motion"
import { AnimatePresence, motion } from "motion/react"
import { FileItem } from "./file-items"

type FileListProps = {
  files: File[]
  onFileRemove: (file: File) => void
}

const TRANSITION = { duration: 0.22, ease: EASE_STANDARD }

// Same file picked twice still gets its own card: identity comes from the
// File object itself, not its metadata (which is identical for duplicates).
const fileIds = new WeakMap<File, number>()
let nextFileId = 0
function fileKey(f: File) {
  let id = fileIds.get(f)
  if (id === undefined) {
    id = ++nextFileId
    fileIds.set(f, id)
  }
  return String(id)
}

export function FileList({ files, onFileRemove }: FileListProps) {
  return (
    <AnimatePresence initial={false}>
      {files.length > 0 && (
        <motion.div
          key="files-list"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={TRANSITION}
          className="w-full min-w-0 overflow-hidden"
        >
          <div className="flex w-full min-w-0 [scrollbar-width:none] flex-row items-start gap-2.5 overflow-x-auto overscroll-x-contain px-3 pt-3 pb-2 sm:gap-3 [&::-webkit-scrollbar]:hidden">
            <AnimatePresence initial={false} mode="popLayout">
              {files.map((file) => (
                <motion.div
                  key={fileKey(file)}
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={TRANSITION}
                  className="shrink-0"
                >
                  <FileItem file={file} onRemove={onFileRemove} />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
