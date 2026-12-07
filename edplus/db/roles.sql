-- Perfis de acesso (lib/roles.ts): administrador, gestor comercial, gestor de
-- formação, editor de conteúdos, direcção (consulta), formador e estudante.
-- O campo user.role já existe e os valores são validados na aplicação.
-- Este script é opcional e NÃO é uma migração Drizzle: só acrescenta a restrição
-- na base de dados. A migração 0011 remove a versão antiga (três perfis); se
-- voltares a aplicar a restrição, mantém esta lista igual a USER_ROLES.

ALTER TABLE "user" ALTER COLUMN role SET DEFAULT 'student';

ALTER TABLE "user" DROP CONSTRAINT IF EXISTS user_role_check;
ALTER TABLE "user" ADD CONSTRAINT user_role_check
  CHECK (role IN ('admin', 'commercial', 'training', 'editor', 'viewer', 'instructor', 'student'));
