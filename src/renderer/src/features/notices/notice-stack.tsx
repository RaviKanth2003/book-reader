// The toast stack (F-001): open errors and storage notices, bottom-right, newest on top. A toast
// stays until the reader dismisses it, unless it has a timeout (F-008's and ADV-04's Undo toasts;
// the store closes it).
import { Toast } from '../../components/ui/toast'
import { useNotices } from '../../stores/notices-store'

export function NoticeStack(): React.JSX.Element {
  const notices = useNotices((state) => state.notices)
  const dismiss = useNotices((state) => state.dismiss)
  const hold = useNotices((state) => state.hold)
  const release = useNotices((state) => state.release)
  return (
    <section
      aria-label="Notifications"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col gap-2"
    >
      {/* The store keeps the newest first, so the newest toast is on top. */}
      {notices.map((notice) => (
        <Toast
          key={notice.id}
          tone={notice.tone}
          message={notice.message}
          action={notice.action}
          onDismiss={() => dismiss(notice.id)}
          onHold={() => hold(notice.id)}
          onRelease={() => release(notice.id)}
        />
      ))}
    </section>
  )
}
