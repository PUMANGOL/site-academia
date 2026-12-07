// Todo o CSS do backoffice vive num só ficheiro, carregado apenas nestas rotas
// (a área do aluno, que usa a mesma casca, recebe-o através de sidebar-shell.tsx).
import "./backoffice.css";
// Estilos próprios de cada módulo (sempre depois da base, para herdarem os tokens).
import "./styles/painel.css";
import "./styles/pedidos.css";
import "./styles/programas.css";
import "./styles/inscricoes.css";
import "./styles/conteudos.css";
import "./styles/sistema.css";
import "./styles/relatorios.css";

export default function BackofficeRootLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return children;
}
