import "server-only"
import {cookies} from "next/headers"
import {client} from "./api"
export const publicApi = client(process.env.API_ORIGIN || "http://127.0.0.1:8080")
export async function serverApi() {
 const token = (await cookies()).get("kiln")?.value
 return client(process.env.API_ORIGIN || "http://127.0.0.1:8080", token ? {Cookie:"kiln="+encodeURIComponent(token)} : {})
}
