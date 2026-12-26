import { serverApi } from "@/generated/server";
import { redirect } from "@/generated/kiln/request";
import Editor from "./editor";
export default async function Studio() {
  const api = await serverApi();
  if ((await api.sessionIndex()).role !== "admin") redirect("/account");
  return (
    <main className="wrap narrow">
      <h1>Inventory</h1>
      <Editor products={await api.productsIndex()} />
    </main>
  );
}
