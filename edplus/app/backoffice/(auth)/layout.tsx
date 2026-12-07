export default function BackofficeAuthLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<div className="admin-shell admin-auth">
			{children}
			<div id="admin-portal-root" />
		</div>
	);
}
