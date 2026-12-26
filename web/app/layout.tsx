import "./style.css";
import { BagLink } from "./shop";
export const metadata = {
  title: "Loam — Studio ceramics",
  description: "Small-batch stoneware for the table and the home.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/jug.svg" />
      </head>
      <body>
        <header>
          <a className="brand" href="/">
            <img width="34" height="40" src="/jug.svg" alt="" />
            Loam
          </a>
          <nav>
            <a href="/#collection">Shop</a>
            <a href="/?category=Tableware#collection">Tableware</a>
            <a href="/?category=Vessels#collection">Vessels</a>
          </nav>
          <aside>
            <a href="/account" aria-label="Account">
              <svg viewBox="0 0 24 24">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21a8 8 0 0116 0" />
              </svg>
            </a>
            <BagLink />
          </aside>
        </header>
        {children}
        <footer>
          <a className="brand" href="/">
            <img width="30" height="36" src="/jug.svg" alt="" />
            Loam
          </a>
          <a href="/docs">Kiln docs</a>
          <a href="/account">Account & orders ↗</a>
        </footer>
      </body>
    </html>
  );
}
