import { renderGuide } from "../guide";
export const metadata = { title: "Kiln developer guide" };
export default function Topic({ params }: { params: { topic: string } }) {
  return renderGuide({ slug: params.topic });
}
