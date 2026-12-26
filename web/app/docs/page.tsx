import { renderGuide } from "./guide";
export const metadata = {
  description: "Build a Go and React application with Kiln.",
};
export default function Docs({
  searchParams,
}: {
  searchParams: { q?: string };
}) {
  return renderGuide({ query: searchParams.q });
}
