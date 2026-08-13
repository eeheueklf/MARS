declare namespace JSX {
  interface IntrinsicElements {
    webview: React.HTMLAttributes<HTMLElement> & { src?: string; className?: string }
  }
}
