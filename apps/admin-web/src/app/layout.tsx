import type {Metadata} from "next";
import "./globals.css";
export const metadata:Metadata={title:"Admin Portal | Karma Phal Jyotish",description:"Authorized administration portal."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="hi"><body>{children}</body></html>}