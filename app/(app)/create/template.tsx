/** Moving between the Create pages: the new one settles in, like a chat does. */
export default function CreateTemplate({
  children,
}: {
  children: React.ReactNode
}) {
  return <div className="orlon-page-in h-full min-h-0">{children}</div>
}
