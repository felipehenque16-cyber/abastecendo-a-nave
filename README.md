# Feirê

Lista de compras por corredor. O **Modo Casal** mantém uma lista online separada das listas e do histórico da conta.

1. No Feirê, entre com sua conta Google e abra **Casal**.
2. Crie uma lista vazia ou selecione **Copiar produtos pendentes da lista atual**. Só nome, quantidade e corredor são copiados; o orçamento, preços, histórico e marcações pessoais permanecem na conta.
3. Copie o convite e passe para uma pessoa. Ela abre o link, entra com a própria conta Google e toca em **Entrar**. O convite só admite uma segunda conta.
4. Os dois podem adicionar, editar e marcar produtos. Se fecharem o site, podem retomar na mesma conta e navegador. Encerrar a lista corta o acesso aos produtos para os dois. Isso não apaga as listas pessoais nem é uma exclusão física dos documentos no Firebase.

## Ativação segura no Firebase

A interface depende de permissões novas no Firestore; o deploy da interface e a publicação das regras são etapas separadas. **Não dê merge nem publique o front-end antes de concluir esta verificação.**

- No projeto Firebase do Feirê, abra **Firestore Database → Rules** com uma conta que administre o projeto.
- Guarde uma cópia privada das regras atuais. Revise os matches sobrepostos, inclusive curingas recursivos, para garantir que nenhum conceda acesso mais amplo a `feireCoupleRooms` ou aos itens. As permissões de regras sobrepostas são combinadas por OU.
- Insira **somente** o bloco [firebase/couple.rules](firebase/couple.rules) dentro do bloco existente `match /databases/{database}/documents`. Preserve as regras de usuários e listas pessoais. Não use `firebase/emulator.rules` em produção.
- Teste a regra combinada com dados fictícios e direitos de dono, convidado e terceira conta. Publique-a somente após confirmar que a parte das listas pessoais ficou igual; depois publique o front-end e teste duas sessões autorizadas com uma lista descartável.

Referência oficial: [Regras do Firestore e regras sobrepostas](https://firebase.google.com/docs/firestore/security/rules-structure).

## Testes com dados fictícios

A lógica de dados pode rodar com Node moderno. O emulador de regras também precisa de Java e usa apenas o projeto local `demo-feire`.

```sh
npm --prefix tests ci
npm --prefix tests test
npm --prefix tests run test:rules
```
