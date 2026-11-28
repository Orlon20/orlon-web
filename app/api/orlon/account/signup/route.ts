import { enter } from "../enter"

export async function POST(request: Request) {
  return enter(request, "signup")
}
