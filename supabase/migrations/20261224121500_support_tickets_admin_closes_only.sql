-- O cliente não encerra automaticamente chamados de suporte.
-- Somente a equipe administrativa pode alterar o status para resolvido/encerrado.
drop policy if exists "support tickets user resolve own" on public.conversor_support_tickets;
