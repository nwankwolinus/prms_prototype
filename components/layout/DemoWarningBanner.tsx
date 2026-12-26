export default function DemoWarningBanner() {
  return (
    <div
      role="note"
      className="border-b border-border-subtle bg-status-warning-bg px-4 py-2 text-center text-body-sm font-medium text-status-warning-fg"
    >
      Demo environment. Do not enter real patient information.
    </div>
  );
}
