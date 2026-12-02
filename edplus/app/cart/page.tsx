import { permanentRedirect } from "next/navigation";

// O site deixou de ter carrinho: o interesse num programa segue pelo pedido de proposta.
export default function CartPage() {
	permanentRedirect("/catalogo");
}
