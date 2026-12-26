export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/jug.svg" />
      </head>
      <body>{children}</body>
    </html>
  );
}
