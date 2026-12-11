import { toast } from "@/components/ui/toast"
import { ANDROID_APP } from "@/lib/android-app"
import { copyImage } from "@/lib/clipboard"
import { downloadImage, shareImage } from "./share-image"

type Picture = Parameters<typeof downloadImage>[0]

const askForUpdate = () =>
  toast({
    title: "Update the Orlon app to save and share pictures.",
    button: {
      label: "Update",
      onClick: () => window.location.assign(ANDROID_APP.href),
    },
    status: "info",
  })

/** Download button behaviour, the same wherever a picture is shown. */
export async function savePicture(image: Picture) {
  const result = await downloadImage(image)
  if (result === "update") askForUpdate()
  if (result === "failed")
    toast({
      title: "Couldn't download the picture.",
      description: "Check your connection and try again.",
      status: "error",
    })
}

/** Share button behaviour. Without a share sheet, the picture is copied. */
export async function sharePicture(image: Picture) {
  const result = await shareImage(image)
  if (result === "update") askForUpdate()
  if (result === "retry")
    toast({ title: "Picture ready. Tap Share again.", status: "info" })
  if (result === "failed")
    toast({
      title: "Couldn't share the picture.",
      description: "Check your connection and try again.",
      status: "error",
    })
  if (result !== "unavailable") return
  try {
    await copyImage(image.src)
    toast({
      title: "Picture copied.",
      description: "Paste it anywhere to share it.",
      status: "success",
    })
  } catch {
    toast({
      title: "Couldn't share the picture.",
      description: "You can still download it.",
      status: "error",
    })
  }
}
