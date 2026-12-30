Espaços é uma visão da barra lateral que agrupa seus projetos em espaços com nome, como um por cliente, e mostra só o espaço escolhido. A aba de cada espaço mostra quantos workspaces precisam de você, então um cliente esperando resposta aparece mesmo enquanto você trabalha em outro.

Escolha em **Settings → Sidebar → Sidebar view**. Crie um espaço com **+** e use **⋯** num projeto (ou segure o dedo nele) para movê-lo para um espaço. Toque de novo na aba do espaço aberto, ou segure qualquer aba, para renomear, reordenar ou excluir. Excluir um espaço só devolve os projetos para "Sem espaço"; nada é apagado no Paseo.

**Todos** lista cada projeto sob o título do seu espaço. Um toque recolhe o projeto e **+** abre um workspace novo nele. As linhas mostram a cor de status do workspace e o tamanho do diff.

Os espaços e seus projetos ficam nas configurações do plugin neste host, então todo app conectado a ele vê os mesmos espaços. O espaço aberto e os projetos recolhidos ficam em cada dispositivo. A visão usa a API de sidebar view do Paseo só com componentes React Native, então funciona igual no desktop, na web e no celular. Ela lê as listas de projetos e workspaces dos hosts conectados e não envia nada para lugar nenhum.
