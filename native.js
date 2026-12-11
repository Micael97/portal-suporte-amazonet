const SECTOR_QUEUES = [
  { ramal: '300', sector: 'Comercial AM', region: 'AM' },
  { ramal: '301', sector: 'Relacionamento PA', region: 'PA' },
  { ramal: '302', sector: 'Sucesso do Cliente', region: 'PA' },
  { ramal: '303', sector: 'Financeiro e Cobrança AM', region: 'AM' },
  { ramal: '304', sector: 'Agendamento PA', region: 'PA' },
  { ramal: '305', sector: 'Relacionamento AM', region: 'AM' },
  { ramal: '307', sector: 'NOC', region: 'Geral' },
  { ramal: '308', sector: 'Agendamento AM', region: 'AM' },
  { ramal: '309', sector: 'Qualidade AM', region: 'AM' }
];

const NATIVE_CONTACTS = [
  // ================= RELACIONAMENTO PA (301) =================
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Micael Alexander Brito Sousa', user: 'micael.sousa', ramal: '1021', role: 'Supervisão' },
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Leonardo Sarmento', user: 'leonardo.sarmento', ramal: '1014', role: 'Supervisão' },
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Antonio David Palheta de Freitas', user: 'antonio.freitas', ramal: '1003', role: 'Call Center' },
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Domingos Azevedo Farias', user: 'domingos.farias', ramal: '1004', role: 'Call Center' },
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Evely Da Silva Castro', user: 'evely.castro', ramal: '1005', role: 'Call Center' },
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Iane Brito de Azevedo', user: 'iane.azevedo', ramal: '1008', role: 'Call Center' },
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Jean Batista Silva', user: 'jean.silva', ramal: '1009', role: 'Call Center' },
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Jhon Lobato da Fonseca', user: 'jhon.lobato', ramal: '1011', role: 'Call Center' },
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Juan Victor Sousa dos Santos', user: 'juan.santos', ramal: '1012', role: 'Call Center' },
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Lucas Mota Bentes', user: 'lucas.bentes', ramal: '1016', role: 'Call Center' },
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Luis Henrique Leal Amaral', user: 'luiz.amaral', ramal: '1017', role: 'Call Center' },
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Matheus Jovino da Costa', user: 'matheus.rodrigues', ramal: '1019', role: 'Call Center' },
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Matheus de Medeiros Tavares', user: 'matheus.tavares', ramal: '1020', role: 'Call Center' },
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Murilo Marinho Costa', user: 'murilo.costa', ramal: '1022', role: 'Call Center' },
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Rodolfo Tavares da Silva', user: 'rodolfo.silva', ramal: '1026', role: 'Call Center' },
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Vitoria Nogueira da Silva', user: 'vitoria.silva', ramal: '1028', role: 'Call Center' },
  { sector: 'Relacionamento PA', sub: '', queue: '301', name: 'Giovanna Seixas Galvão', user: 'giovanna.galvao', ramal: '1069', role: 'Call Center' },

  // ================= SUCESSO DO CLIENTE (302) =================
  { sector: 'Sucesso do Cliente', sub: '', queue: '302', name: 'Lucas Gabriel Vieira Batista', user: 'lucas.batista', ramal: '1015', role: 'Supervisor' },
  { sector: 'Sucesso do Cliente', sub: '', queue: '302', name: 'Adria Tamiles Lima Paulo', user: 'adria.paulo', ramal: '1001', role: 'Call Center' },
  { sector: 'Sucesso do Cliente', sub: '', queue: '302', name: 'Geraldo Figueira dos Santos', user: 'geraldo.santos', ramal: '1006', role: 'Call Center' },
  { sector: 'Sucesso do Cliente', sub: '', queue: '302', name: 'Jesue Rebelo da Silva', user: 'jesue.silva', ramal: '1010', role: 'Call Center' },
  { sector: 'Sucesso do Cliente', sub: '', queue: '302', name: 'Jose Neto Lemos Nascimento', user: 'neto.nascimento', ramal: '1023', role: 'Call Center' },
  { sector: 'Sucesso do Cliente', sub: '', queue: '302', name: 'Phelipe Cunha Moreira', user: 'phelipe.moreira', ramal: '1024', role: 'Call Center' },
  { sector: 'Sucesso do Cliente', sub: '', queue: '302', name: 'Raíssa Victória Palheta de Freitas', user: 'raissa.freitas', ramal: '1025', role: 'Call Center' },
  { sector: 'Sucesso do Cliente', sub: '', queue: '302', name: 'Rosenilda de Lima Vieira', user: 'rosenilda.vieira', ramal: '1027', role: 'Call Center' },

  // ================= AGENDAMENTO PA (304) =================
  { sector: 'Agendamento PA', sub: '', queue: '304', name: 'Syndel', user: 'syndel', ramal: '', role: 'Supervisão' },
  { sector: 'Agendamento PA', sub: '', queue: '304', name: 'Clarissa Oliveira Luczynski Ponte Souza', user: 'clarisse.souza', ramal: '1007', role: 'Usuário' },
  { sector: 'Agendamento PA', sub: '', queue: '304', name: 'Nátria Maiane Batista Oliveira', user: 'natria.oliveira', ramal: '1029', role: 'Usuário' },
  { sector: 'Agendamento PA', sub: '', queue: '304', name: 'Cleiverson Dougas Da Silva Moreira', user: 'cleiverson.moreira', ramal: '1030', role: 'Usuário' },
  { sector: 'Agendamento PA', sub: '', queue: '304', name: 'Gabriela Rodrigues Aciole', user: 'gabriela.aciole', ramal: '1031', role: 'Usuário' },
  { sector: 'Agendamento PA', sub: '', queue: '304', name: 'Jamille Vitória Bomfim Catunda', user: 'Jamille.catunda', ramal: '1032', role: 'Usuário' },

  // ================= AGENDAMENTO AM (308) =================
  { sector: 'Agendamento AM', sub: '', queue: '308', name: 'Eliandra Maia', user: 'Eliandra', ramal: '', role: 'Coordenação' },
  { sector: 'Agendamento AM', sub: '', queue: '308', name: 'Laila Rebeca da Silva Lucas', user: 'laila.silva', ramal: '1002', role: 'Usuário' },
  { sector: 'Agendamento AM', sub: '', queue: '308', name: 'Marcela Galusso dos Santos', user: 'marcela.galusso', ramal: '1083', role: 'Usuário' },
  { sector: 'Agendamento AM', sub: '', queue: '308', name: 'Lucas Glória da Costa', user: 'lucas.gloria', ramal: '1084', role: 'Usuário' },
  { sector: 'Agendamento AM', sub: '', queue: '308', name: 'João Vitor Brito de Menezes', user: 'joao.brito', ramal: '1085', role: 'Usuário' },
  { sector: 'Agendamento AM', sub: '', queue: '308', name: 'Juliane Renata Raposo da Cunha', user: 'juliane.raposo', ramal: '1086', role: 'Usuário' },
  { sector: 'Agendamento AM', sub: '', queue: '308', name: 'João Glenes Silva da Costa Filho', user: 'joao.glenes', ramal: '1087', role: 'Usuário' },

  // ================= COMERCIAL AM (300) =================
  { sector: 'Comercial AM', sub: '', queue: '300', name: 'Camila Modesto', user: 'camila.modesto', ramal: '', role: 'Supervisor' },
  { sector: 'Comercial AM', sub: '', queue: '300', name: 'Jessica Martins', user: 'jessica.martins', ramal: '', role: 'Supervisor' },
  { sector: 'Comercial AM', sub: '', queue: '300', name: 'Beatriz Anjos', user: 'beatriz.anjos', ramal: '1058', role: 'Usuário' },
  { sector: 'Comercial AM', sub: '', queue: '300', name: 'Lidiane Colares', user: 'lidiane.colares', ramal: '1059', role: 'Usuário' },
  { sector: 'Comercial AM', sub: '', queue: '300', name: 'Bruno Gomes', user: 'bruno.gomes', ramal: '1060', role: 'Usuário' },
  { sector: 'Comercial AM', sub: '', queue: '300', name: 'Jackeline Silva', user: 'jackeline.silva', ramal: '1061', role: 'Usuário' },
  { sector: 'Comercial AM', sub: '', queue: '300', name: 'Jefferson Coriolano', user: 'jefferson.coriolano', ramal: '1062', role: 'Usuário' },
  { sector: 'Comercial AM', sub: '', queue: '300', name: 'Pedro Victor', user: 'pedro.victor', ramal: '1063', role: 'Usuário' },
  { sector: 'Comercial AM', sub: '', queue: '300', name: 'Ingrid Andrade dos Santos', user: 'ingrid.santos', ramal: '1088', role: 'Usuário' },
  { sector: 'Comercial AM', sub: '', queue: '300', name: 'Aline do Carmo Carneiro', user: 'aline.carneiro', ramal: '1089', role: 'Usuário' },

  // ================= FINANCEIRO E COBRANÇA AM (303) =================
  { sector: 'Financeiro e Cobrança AM', sub: 'Supervisão', queue: '303', name: 'Evaneida do Socorro Soares Cardoso', user: 'eva.soares', ramal: '', role: 'Supervisor' },
  { sector: 'Financeiro e Cobrança AM', sub: 'Financeiro AMZ', queue: '303', name: 'Erika Coutinho de Oliveira', user: 'erika.oliveira', ramal: '1035', role: 'Usuário' },
  { sector: 'Financeiro e Cobrança AM', sub: 'Financeiro AMZ', queue: '303', name: 'Michelle Souza de Souza', user: 'michelle.souza', ramal: '1036', role: 'Usuário' },
  { sector: 'Financeiro e Cobrança AM', sub: 'Financeiro AMZ', queue: '303', name: 'Davi Santos', user: 'davi.santos', ramal: '1037', role: 'Usuário' },
  { sector: 'Financeiro e Cobrança AM', sub: 'Financeiro AMZ', queue: '303', name: 'Paulo Victor de Vasconcelos Cavalcante', user: 'paulo.victor', ramal: '1039', role: 'Usuário' },
  { sector: 'Financeiro e Cobrança AM', sub: 'Financeiro AMZ', queue: '303', name: 'Jamile Vitoria Castro Sousa', user: 'jamile.vitoria', ramal: '1040', role: 'Usuário' },
  { sector: 'Financeiro e Cobrança AM', sub: 'Financeiro AMZ', queue: '303', name: 'Celimara da Costa Benzaquem', user: 'celimara', ramal: '1064', role: 'Usuário' },
  { sector: 'Financeiro e Cobrança AM', sub: 'Financeiro AMZ', queue: '303', name: 'Lucidalva Silva dos Santos', user: 'lucidalva', ramal: '1065', role: 'Usuário' },
  { sector: 'Financeiro e Cobrança AM', sub: 'Financeiro AMZ', queue: '303', name: 'Ana Stephanie Santos Carvalho', user: 'ana.carvalho', ramal: '1066', role: 'Usuário' },
  { sector: 'Financeiro e Cobrança AM', sub: 'Financeiro AMZ', queue: '303', name: 'Rayanne Moura', user: 'rayanne', ramal: '1067', role: 'Usuário' },
  { sector: 'Financeiro e Cobrança AM', sub: 'Cobrança AMZ', queue: '303', name: 'Hederluzia Silva da Costa', user: 'hederluzia.costa', ramal: '1038', role: 'Usuário' },
  { sector: 'Financeiro e Cobrança AM', sub: 'Cobrança AMZ', queue: '303', name: 'Renato Alves', user: 'renato.alves', ramal: '1102', role: 'Usuário', obs: 'Criar acesso' },
  { sector: 'Financeiro e Cobrança AM', sub: 'Cobrança AMZ', queue: '303', name: 'Emely Larissa Diniz Rocha', user: 'emely.diniz', ramal: '1104', role: 'Usuário' },
  { sector: 'Financeiro e Cobrança AM', sub: 'Cobrança AMZ', queue: '303', name: 'Joana Silva de Souza', user: 'joana.silva', ramal: '1106', role: 'Usuário' },

  // ================= RELACIONAMENTO AM (305) =================
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Patrick Wiliam Soares de Souza', user: 'patrick.souza', ramal: '', role: 'Adm' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Emanuel Victor de Oliveira Brito', user: 'emanuel.brito', ramal: '', role: 'Supervisor' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Daíza Tainah de Souza Gonçalves', user: 'daiza.gonçalves', ramal: '', role: 'Supervisor' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Adriel Bezerra dos Santos', user: 'adriel.santos', ramal: '1018', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Anderson Flor de Almeida', user: 'anderson.almeida', ramal: '1033', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Andre Lucas do Amaral Siqueira', user: 'andre.siqueira', ramal: '1034', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Giovanni Brito de Souza', user: 'giovanni.souza', ramal: '1041', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Italo Marques Correa', user: 'italo.correa', ramal: '1042', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'João Vitor Beltrão Siqueira', user: 'joao.siqueira', ramal: '1043', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Karolina Siza de Castro', user: 'karolina.Castro', ramal: '1044', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Kelvin Caio Maciel Figueira', user: 'kelvin.figueira', ramal: '1045', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Laiz Fonseca de Sousa', user: 'laiz.sousa', ramal: '', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Lohanna Reboucas Nascimento', user: 'lohanna.nascimento', ramal: '1047', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Luiz Victor Michiles Bezerra', user: 'luiz.bezerra', ramal: '1048', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Marilia da Silva Castilho', user: 'marilia.castilho', ramal: '1049', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Matheus dos Santos Ruiz', user: 'matheus.ruiz', ramal: '1050', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Matheus Manso Correa', user: 'matheus.correa', ramal: '1051', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Mell Wanny dos Santos de Abreu', user: 'mell.abreu', ramal: '1052', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Patrick Edilson Ferreira Pinheiro', user: 'patrick.pinheiro', ramal: '1053', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Paulo Henrique Castro de Oliveira', user: 'paulo.oliveira', ramal: '1054', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Thais Tavares de Souza', user: 'thais.souza', ramal: '1055', role: 'Usuário', obs: 'Verificar ramal 1055' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Valéria Quaresma Pereira', user: 'valeria.pereira', ramal: '1056', role: 'Usuário' },
  { sector: 'Relacionamento AM', sub: '', queue: '305', name: 'Vitória Marques de Lima', user: 'vitoria.lima', ramal: '1057', role: 'Usuário' },

  // ================= NOC (307) =================
  { sector: 'NOC', sub: '', queue: '307', name: 'Janderson Oliveira Barbosa', user: 'janderson.barbosa', ramal: '', role: 'Supervisor' },
  { sector: 'NOC', sub: '', queue: '307', name: 'Victor Emanuel Medeiros da Cunha', user: 'victor.cunha', ramal: '', role: 'Supervisor' },
  { sector: 'NOC', sub: '', queue: '307', name: 'João Victor Sanches Ferreira', user: 'João.sanches', ramal: '1107', role: 'Supervisor' },
  { sector: 'NOC', sub: '', queue: '307', name: 'Gabriel Ramos de Sousa', user: 'Gabriel.sousa', ramal: '1108', role: 'Supervisor' },
  { sector: 'NOC', sub: '', queue: '307', name: 'Gisela dos Santos Souza', user: 'gisela.souza', ramal: '1109', role: 'Supervisor' },
  { sector: 'NOC', sub: '', queue: '307', name: 'Mariane Abigail Oliveira Dias', user: 'mariane.dias', ramal: '1110', role: 'Supervisor' },
  { sector: 'NOC', sub: '', queue: '307', name: 'Flavio Augusto de Souza Lima', user: 'flavio.lima', ramal: '1111', role: 'Supervisor' },

  // ================= QUALIDADE AM (309) =================
  { sector: 'Qualidade AM', sub: '', queue: '309', name: 'Luciana Emanoelly Lima', user: 'luciana.lima', ramal: '', role: 'Supervisor' },
  { sector: 'Qualidade AM', sub: '', queue: '309', name: 'Vitor Hugo Ferreira da Silva', user: 'victor.ferreira', ramal: '', role: 'Supervisor' },
  { sector: 'Qualidade AM', sub: '', queue: '309', name: 'Thais de Souza Brito', user: 'thais.souza', ramal: '1055', role: 'Usuário', obs: 'Verificar ramal 1055' },
  { sector: 'Qualidade AM', sub: '', queue: '309', name: 'Tatiana Brito de Souza', user: 'tatiana.brito', ramal: '1090', role: 'Usuário' },
  { sector: 'Qualidade AM', sub: '', queue: '309', name: 'Yasmmin Deuza Maciel', user: 'yasmin.deuza', ramal: '1091', role: 'Usuário' },
  { sector: 'Qualidade AM', sub: '', queue: '309', name: 'Adria da Costa Bezerra', user: 'adria.costa', ramal: '1092', role: 'Usuário' },
  { sector: 'Qualidade AM', sub: '', queue: '309', name: 'Laryssa Silva da Costa', user: 'laryssa.silva', ramal: '1093', role: 'Usuário' },
  { sector: 'Qualidade AM', sub: '', queue: '309', name: 'Adriana Pereira Leal', user: 'adriana.pereira', ramal: '1094', role: 'Usuário' },
  { sector: 'Qualidade AM', sub: '', queue: '309', name: 'Camila Ferreira Peres', user: 'camila.peres', ramal: '1095', role: 'Usuário' },
  { sector: 'Qualidade AM', sub: '', queue: '309', name: 'Sarabela de Castro Silva', user: 'sarabela.castro', ramal: '1096', role: 'Usuário' },
  { sector: 'Qualidade AM', sub: '', queue: '309', name: 'Micaelly Raissa da Silva Nascimento', user: 'micaelly.silva', ramal: '1097', role: 'Usuário' },
  { sector: 'Qualidade AM', sub: '', queue: '309', name: 'Raissa Eduarda Cardoso dos Santos', user: 'raissa.cardoso', ramal: '1098', role: 'Usuário' },
  { sector: 'Qualidade AM', sub: '', queue: '309', name: 'Kassia Souza do Vale', user: 'kassia.vale', ramal: '1099', role: 'Usuário' },
  { sector: 'Qualidade AM', sub: '', queue: '309', name: 'Wesllany da Silva e Silva', user: 'wesllany.silva', ramal: '1100', role: 'Usuário' },
  { sector: 'Qualidade AM', sub: '', queue: '309', name: 'Maria Eduarda Pinheiro Moraes', user: 'maria.pinheiro', ramal: '1101', role: 'Usuário' },

  // ================= LOJAS PA =================
  { sector: 'Lojas PA', sub: 'Óbidos', queue: '', name: 'Rosa Helen', user: 'rosa.helen', ramal: '1070', role: 'Recepção' },
  { sector: 'Lojas PA', sub: 'Óbidos', queue: '', name: 'Daniele Nunes', user: 'daniele.nunes', ramal: '1071', role: 'Recepção' },
  { sector: 'Lojas PA', sub: 'Uruará', queue: '', name: 'Bruna Lima', user: 'bruna.lima', ramal: '1072', role: 'Recepção' },
  { sector: 'Lojas PA', sub: 'Uruará', queue: '', name: 'Lorena Sampaio', user: 'lorena.sampaio', ramal: '1073', role: 'Recepção' },
  { sector: 'Lojas PA', sub: 'Itaituba', queue: '', name: 'Gisele', user: 'gisele.muniz', ramal: '1074', role: 'Recepção' },
  { sector: 'Lojas PA', sub: 'Itaituba', queue: '', name: 'Ana Karoline', user: 'ana.karonine', ramal: '1075', role: 'Recepção' },
  { sector: 'Lojas PA', sub: 'Alenquer', queue: '', name: 'Carla Silva', user: 'carla.silva', ramal: '1076', role: 'Recepção' },
  { sector: 'Lojas PA', sub: 'Mojuí dos Campos', queue: '', name: 'Isaac Junio Ferreira Amorim', user: 'Isaac.amorim', ramal: '1077', role: 'Recepção' },
  { sector: 'Lojas PA', sub: 'Mojuí dos Campos', queue: '', name: 'Gabriela Caroline da Silva Soares', user: 'Gabriela.soares', ramal: '1078', role: 'Recepção' },
  { sector: 'Lojas PA', sub: 'Marabá', queue: '', name: 'Jamilly Rodrigues Patricio', user: 'jamilly.patricio', ramal: '1079', role: 'Recepção' },
  { sector: 'Lojas PA', sub: 'Marabá', queue: '', name: 'Naiane Emanuela da Silva Santos', user: 'naiane.santos', ramal: '1080', role: 'Recepção' },
  { sector: 'Lojas PA', sub: 'Belterra', queue: '', name: 'Maria Eduarda Carmo da Silva', user: 'maria.silva', ramal: '1081', role: 'Recepção' },
  { sector: 'Lojas PA', sub: 'Belterra', queue: '', name: 'Rivana Sousa Santos', user: 'rivana.santos', ramal: '1082', role: 'Recepção' },
  { sector: 'Lojas PA', sub: 'Oriximiná', queue: '', name: 'Ailanne Cristine de Souza Pereira', user: 'ailanne', ramal: '1130', role: 'Recepção' },
  { sector: 'Lojas PA', sub: 'Oriximiná', queue: '', name: 'Karine Cancio da Silva', user: 'karine.silva', ramal: '1131', role: 'Recepção' },
  { sector: 'Lojas PA', sub: 'Oriximiná', queue: '', name: 'Gabriela Rodrigues Aciole', user: 'gabriel.aciole', ramal: '1132', role: 'Recepção' },

  // ================= LOJAS AM =================
  { sector: 'Lojas AM', sub: 'São José AMZ', queue: '', name: 'Ellem Caroline Araújo da Silva', user: 'ellem.araujo', ramal: '1112', role: 'Recepção' },
  { sector: 'Lojas AM', sub: 'São José AMZ', queue: '', name: 'Shirlen Lioça Mesquita', user: 'shirlen.lioça', ramal: '1113', role: 'Recepção' },
  { sector: 'Lojas AM', sub: 'Parintins AMZ', queue: '', name: 'Nalanda da Silva Ramos', user: 'nalanda.ramos', ramal: '1114', role: 'Recepção' },
  { sector: 'Lojas AM', sub: 'Parintins AMZ', queue: '', name: 'Guilherme Matos Monteiro de Souza', user: 'guilherme.matos', ramal: '1117', role: 'Recepção' },
  { sector: 'Lojas AM', sub: 'Manacapuru AMZ', queue: '', name: 'Maria Aurilene Rodrigues Araújo', user: 'maria.araujo', ramal: '1119', role: 'Recepção' },
  { sector: 'Lojas AM', sub: 'Manacapuru AMZ', queue: '', name: 'Kedma Cristine Custódio de Araújo', user: 'kedma.araujo', ramal: '1121', role: 'Recepção' },
  { sector: 'Lojas AM', sub: 'Manacapuru AMZ', queue: '', name: 'Larissa Thayná Falcão Oliveira', user: 'larissa.falcao', ramal: '1122', role: 'Recepção' },
  { sector: 'Lojas AM', sub: 'Rio Preto da Eva AMZ', queue: '', name: 'Amanda Gomes De Souza', user: 'amanda.gomes', ramal: '1123', role: 'Recepção' },
  { sector: 'Lojas AM', sub: 'Rio Preto da Eva AMZ', queue: '', name: 'Raquel Silva de Souza', user: 'raquel.silva', ramal: '1124', role: 'Recepção' },
  { sector: 'Lojas AM', sub: 'Iranduba AMZ', queue: '', name: 'Veronica de Souza', user: 'veronica.souza', ramal: '1126', role: 'Recepção' },
  { sector: 'Lojas AM', sub: 'Itacoatiara AMZ', queue: '', name: 'Rayane Neves Lira', user: 'rayane.neves', ramal: '1127', role: 'Recepção' },
  { sector: 'Lojas AM', sub: 'Itacoatiara AMZ', queue: '', name: 'Pedro Jhevison Menezes de Souza', user: 'pedro.menezes', ramal: '1128', role: 'Recepção' },
  { sector: 'Lojas AM', sub: 'Presidente Figueiredo AMZ', queue: '', name: 'Kayany Ribeiro Braga', user: 'kayany.ribeiro', ramal: '1129', role: 'Recepção' }
];

const ALL_SECTORS = [
  'Todos',
  'Relacionamento PA',
  'Sucesso do Cliente',
  'Agendamento PA',
  'Lojas PA',
  'NOC',
  'Relacionamento AM',
  'Comercial AM',
  'Financeiro e Cobrança AM',
  'Agendamento AM',
  'Qualidade AM',
  'Lojas AM'
];

const esc = (str) => String(str ?? '').replace(/[&<>"']/g, m => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[m]));

const norm = (str) => String(str ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .trim();

function copyText(text, onDone) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(onDone).catch(() => fallbackCopy(text, onDone));
  } else {
    fallbackCopy(text, onDone);
  }
}

function fallbackCopy(text, cb) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch (_) {}
  document.body.removeChild(ta);
  cb();
}

export function initNative(container) {
  if (!container) return;

  const state = {
    sector: 'Todos',
    search: '',
    onlyWithRamal: false
  };

  container.innerHTML = `
    <div class="space-y-4 w-full max-w-full">
      <!-- Cabeçalho -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <span class="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
                Telefonia NATIVE
              </span>
              <span class="text-xs text-slate-400">Transferência Rápida &amp; Diretório de Ramais</span>
            </div>
            <h2 class="text-base sm:text-lg font-extrabold text-white mt-1">
              Ramais de Setores e Agentes — Plataforma NATIVE
            </h2>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <div class="relative">
              <input id="nat-search" type="text" placeholder="Buscar nome, ramal, setor ou cidade..."
                class="w-64 sm:w-72 pl-3 pr-7 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400" />
              <button id="nat-clear-search" type="button" title="Limpar busca"
                class="hidden absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs font-bold">✕</button>
            </div>
            <label class="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300 cursor-pointer select-none">
              <input id="nat-only-ramal" type="checkbox" class="accent-sky-500 rounded" />
              <span>Só com ramal</span>
            </label>
          </div>
        </div>

        <!-- Ramais Gerais de Transferência por Setor (300 a 309) -->
        <div class="pt-3 border-t border-slate-800 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
              Ramais Gerais dos Setores (Clique para copiar e transferir)
            </span>
            <span class="text-[10px] text-slate-400">Clique no número para copiar</span>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            ${SECTOR_QUEUES.map(q => `
              <button type="button" data-copy-ramal="${esc(q.ramal)}" data-copy-label="${esc(q.sector)}"
                class="nat-copy-btn group flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/85 hover:bg-sky-950/50 border border-slate-800 hover:border-sky-500/50 text-left transition">
                <div class="min-w-0">
                  <div class="text-[11px] font-bold text-slate-100 truncate">${esc(q.sector)}</div>
                  <div class="text-[10px] text-slate-400">Fila do setor</div>
                </div>
                <span class="px-2 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 font-mono text-xs font-extrabold text-sky-300 group-hover:bg-sky-500 group-hover:text-slate-950 transition shrink-0">
                  ${esc(q.ramal)}
                </span>
              </button>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- Filtros por Setor -->
      <div id="nat-sector-tabs" class="flex flex-wrap items-center gap-1.5"></div>

      <!-- Tabela de Agentes e Ramais -->
      <div class="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden shadow-xl">
        <div class="px-4 py-2.5 bg-slate-800/80 border-b border-slate-800 flex items-center justify-between gap-2 text-xs">
          <span id="nat-count-lbl" class="font-bold text-slate-200">0 registros</span>
          <span class="text-[11px] text-slate-400">Clique em qualquer ramal para copiar</span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="bg-slate-950/70 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                <th class="py-2.5 px-3">Colaborador</th>
                <th class="py-2.5 px-3">Setor / Unidade</th>
                <th class="py-2.5 px-3">Usuário Native</th>
                <th class="py-2.5 px-3 text-center">Perfil</th>
                <th class="py-2.5 px-3 text-center">Fila</th>
                <th class="py-2.5 px-3 text-right">Ramal</th>
              </tr>
            </thead>
            <tbody id="nat-tbody" class="divide-y divide-slate-800/70"></tbody>
          </table>
        </div>
      </div>

      <!-- Toast -->
      <div id="nat-toast" class="hidden fixed bottom-4 right-4 z-50 px-4 py-2 rounded-lg bg-slate-900 border border-emerald-500/60 text-emerald-300 text-xs font-bold shadow-2xl"></div>
    </div>
  `;

  const searchInput = container.querySelector('#nat-search');
  const clearBtn = container.querySelector('#nat-clear-search');
  const onlyRamalChk = container.querySelector('#nat-only-ramal');
  const sectorTabsEl = container.querySelector('#nat-sector-tabs');
  const countLbl = container.querySelector('#nat-count-lbl');
  const tbody = container.querySelector('#nat-tbody');
  const toastEl = container.querySelector('#nat-toast');

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(window.__natToastTimer);
    window.__natToastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2000);
  }

  function render() {
    const q = norm(state.search);

    sectorTabsEl.innerHTML = ALL_SECTORS.map(sec => {
      const act = state.sector === sec;
      return `
        <button type="button" data-sec="${esc(sec)}"
          class="nat-sec-btn px-3 py-1.5 rounded-lg text-xs transition ${
            act
              ? 'bg-blue-600 text-white font-bold'
              : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800 font-semibold'
          }">
          ${esc(sec)}
        </button>
      `;
    }).join('');

    const filtered = NATIVE_CONTACTS.filter(item => {
      if (state.sector !== 'Todos' && item.sector !== state.sector) return false;
      if (state.onlyWithRamal && !item.ramal) return false;
      if (!q) return true;
      const hay = norm(`${item.name} ${item.user} ${item.sector} ${item.sub} ${item.ramal} ${item.queue} ${item.role}`);
      return hay.includes(q);
    });

    clearBtn.classList.toggle('hidden', !state.search);
    countLbl.textContent = `${filtered.length} ${filtered.length === 1 ? 'colaborador encontrado' : 'colaboradores encontrados'}`;

    if (!filtered.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="py-8 text-center text-slate-500">
            Nenhum agente ou ramal encontrado para este filtro.
          </td>
        </tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(item => {
      const unitTxt = item.sub ? `${item.sector} • ${item.sub}` : item.sector;
      const roleCls = /supervis|coord|adm/i.test(item.role)
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
        : 'bg-slate-800 text-slate-300 border-slate-700';

      const obsHtml = item.obs
        ? `<span class="ml-1.5 px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-[10px] font-bold text-rose-300">${esc(item.obs)}</span>`
        : '';

      const queueHtml = item.queue
        ? `<button type="button" data-copy-ramal="${esc(item.queue)}" data-copy-label="Fila ${esc(item.sector)}"
             class="nat-copy-btn px-2 py-0.5 rounded bg-slate-800 hover:bg-sky-600 text-sky-300 hover:text-white font-mono text-[11px] font-bold transition"
             title="Copiar ramal da fila ${esc(item.sector)}">${esc(item.queue)}</button>`
        : '<span class="text-slate-600">—</span>';

      const ramalHtml = item.ramal
        ? `<button type="button" data-copy-ramal="${esc(item.ramal)}" data-copy-label="${esc(item.name)}"
             class="nat-copy-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 border border-emerald-500/40 text-emerald-300 hover:text-slate-950 font-mono text-xs font-extrabold transition"
             title="Copiar ramal ${esc(item.ramal)}">
             <span>${esc(item.ramal)}</span>
           </button>`
        : '<span class="text-[11px] text-slate-500 italic">Sem ramal</span>';

      return `
        <tr class="hover:bg-slate-800/40 transition">
          <td class="py-2.5 px-3 font-semibold text-slate-100">
            ${esc(item.name)}${obsHtml}
          </td>
          <td class="py-2.5 px-3 text-slate-300">${esc(unitTxt)}</td>
          <td class="py-2.5 px-3 font-mono text-[11px] text-slate-400">${esc(item.user)}</td>
          <td class="py-2.5 px-3 text-center">
            <span class="px-2 py-0.5 rounded border text-[10px] font-bold ${roleCls}">${esc(item.role)}</span>
          </td>
          <td class="py-2.5 px-3 text-center">${queueHtml}</td>
          <td class="py-2.5 px-3 text-right">${ramalHtml}</td>
        </tr>
      `;
    }).join('');
  }

  searchInput.addEventListener('input', (e) => {
    state.search = e.target.value;
    render();
  });

  clearBtn.addEventListener('click', () => {
    state.search = '';
    searchInput.value = '';
    render();
    searchInput.focus();
  });

  onlyRamalChk.addEventListener('change', (e) => {
    state.onlyWithRamal = e.target.checked;
    render();
  });

  sectorTabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.nat-sec-btn');
    if (btn) {
      state.sector = btn.dataset.sec;
      render();
    }
  });

  container.addEventListener('click', (e) => {
    const btn = e.target.closest('.nat-copy-btn');
    if (!btn) return;
    const ramal = btn.dataset.copyRamal;
    const label = btn.dataset.copyLabel;
    copyText(ramal, () => showToast(`✓ Ramal ${ramal} (${label}) copiado!`));
  });

  render();
}
