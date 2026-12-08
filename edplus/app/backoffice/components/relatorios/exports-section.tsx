import { Section } from "@/app/backoffice/components/ui";
import type { Period } from "@/lib/backoffice-period";
import type { ReportDefinition } from "@/lib/reports";
import { ExportForm, type ExportOptions } from "./export-form";

// Fim de cada separador: os relatórios em Excel desse assunto que o perfil pode pedir.
// Sem nenhum (perfil sem reports.export ou sem acesso aos dados) a secção não aparece.
export function ExportsSection({
	definitions,
	options,
	period,
	email,
	id,
}: {
	definitions: readonly ReportDefinition[];
	options: ExportOptions;
	period: Period;
	email: string;
	id: string;
}) {
	if (definitions.length === 0) return null;
	const defaults = { from: period.fromDay ?? "", to: period.toDay ?? "", label: period.label };

	return (
		<Section
			id={id}
			title="Exportar para Excel"
			description={`O ficheiro é preparado em segundo plano e chega por e-mail a ${email}, com uma folha de resumo e uma de dados. Contém dados pessoais: trate-o com confidencialidade.`}
		>
			<div className="bo-grid">
				{/* key com as datas: um período novo na página volta a preencher o formulário. */}
				{definitions.map((definition) => (
					<ExportForm
						key={`${definition.type}|${defaults.from}|${defaults.to}`}
						className={definitions.length > 1 ? "bo-col-6" : undefined}
						primary={definitions.length === 1}
						definition={definition}
						options={options}
						defaults={defaults}
						email={email}
					/>
				))}
			</div>
		</Section>
	);
}
