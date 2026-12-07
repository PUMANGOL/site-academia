// Peças pequenas partilhadas pelos separadores dos relatórios.

// Cabeçalho de uma tabela que faz de painel (título h3 e frase de leitura), no lugar
// da barra de ferramentas do DataTable, com as mesmas classes do cabeçalho do Panel.
export function TableHead({ title, description }: { title: string; description?: string }) {
	return (
		<div className="bo-panel-head">
			<div className="bo-panel-heading">
				<h3 className="bo-panel-title">{title}</h3>
				{description ? <p className="bo-panel-description">{description}</p> : null}
			</div>
		</div>
	);
}
