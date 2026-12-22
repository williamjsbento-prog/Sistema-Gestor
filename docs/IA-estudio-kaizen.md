# Integração futura com o Claude: "Elaborar com IA"

Objetivo: a pessoa descreve o problema ou o processo com as próprias palavras e o sistema
monta o primeiro rascunho da análise (Ishikawa, 5 Porquês ou mapa de processo) para ela revisar.

## Como vai funcionar

1. O botão **Elaborar com IA** (hoje desabilitado) abre um campo de texto livre.
2. O app chama uma Edge Function `kaizen-ia` (a criar) com `{ ferramenta_id, tipo, descricao }`.
3. A função, no servidor:
   - confere que o usuário pode editar a análise (mesma regra de `ferramentas` na RLS);
   - aplica limite de uso por empresa e por plano (ex.: só Profissional, N gerações por mês);
   - chama a API do Claude com a chave guardada como segredo do Supabase (nunca no navegador);
   - pede a resposta em JSON no formato do tipo (ver contrato abaixo) e **valida** o JSON
     (tamanho, campos, tipos) antes de devolver.
4. O editor abre o resultado como sugestão; nada é salvo sem a pessoa aceitar (Ctrl+Z desfaz).

## Contrato (os formatos já existem em `src/domain/ferramentas.ts`)

| Ferramenta | Formato | O que a IA preenche |
|---|---|---|
| Ishikawa | `DadosIshikawa` | efeito + causas em cada um dos 6M |
| 5 Porquês | `DadosCincoPorques` | problema, cadeia de porquês, causa raiz, contramedidas |
| Mapeamento | texto de etapas → `processoDeEtapas()` | uma etapa por linha: `Área: etapa`, `? decisão`, `[doc] documento` |

No mapeamento, a IA não desenha coordenadas: ela escreve as etapas no mesmo formato do
botão **Gerar de etapas**, e o layout automático que já existe monta raias, tarefas e setas.
Isso mantém a saída pequena, fácil de validar e de corrigir.

## Cuidados

- O texto descrito pelo usuário vai para a API: avisar na tela e respeitar a política de dados da empresa.
- Nada de HTML vindo da IA: só JSON validado, renderizado pelos componentes atuais.
- Registrar na auditoria quem gerou, quando e com qual modelo.
