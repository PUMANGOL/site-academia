import { permanentRedirect } from "next/navigation";

// O site deixou de ter pagamento online: o interesse num programa segue pelo pedido de proposta.
export default function CheckoutPage() {
	permanentRedirect("/catalogo");
}
