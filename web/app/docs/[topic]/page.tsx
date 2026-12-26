import { renderGuide } from "../guide";
export const metadata = {
  description: "Build a Go and React application with Kiln.",
};
export default function Topic({ params }: { params: { topic: string } }) {
  return renderGuide({ slug: params.topic });
}
