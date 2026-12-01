import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { useDados } from "../data/DadosContext";
import { colors } from "../theme";
import { BarraAbas } from "./BarraAbas";
import type { AbasParamList, RaizParamList } from "./tipos";

import { LoginScreen } from "../screens/LoginScreen";
import { EsqueciSenhaScreen } from "../screens/EsqueciSenhaScreen";
import { PrimeiroAcessoScreen } from "../screens/PrimeiroAcessoScreen";
import { InicioScreen } from "../screens/InicioScreen";
import { AcolhidosScreen } from "../screens/AcolhidosScreen";
import { ProntuarioScreen } from "../screens/ProntuarioScreen";
import { RegistroRapidoScreen } from "../screens/RegistroRapidoScreen";
import { DiarioScreen } from "../screens/DiarioScreen";
import { EstoqueScreen } from "../screens/EstoqueScreen";
import { NovaEntradaScreen } from "../screens/NovaEntradaScreen";
import { DoacoesScreen } from "../screens/DoacoesScreen";
import { PainelScreen } from "../screens/coordenacao/PainelScreen";
import { GestaoScreen } from "../screens/coordenacao/GestaoScreen";
import { EquipeScreen } from "../screens/coordenacao/EquipeScreen";
import { UsuarioScreen } from "../screens/coordenacao/UsuarioScreen";
import { NovoUsuarioScreen } from "../screens/coordenacao/NovoUsuarioScreen";
import { CadastrarAcolhidoScreen } from "../screens/coordenacao/CadastrarAcolhidoScreen";
import { RelatoriosScreen } from "../screens/coordenacao/RelatoriosScreen";
import { AuditoriaScreen } from "../screens/coordenacao/AuditoriaScreen";
import { ConfiguracoesScreen } from "../screens/coordenacao/ConfiguracoesScreen";

const Pilha = createNativeStackNavigator<RaizParamList>();
const Abas = createBottomTabNavigator<AbasParamList>();

const tema = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: colors.background, primary: colors.primary },
};

/** Educadora, supervisora, equipe técnica e administrativo. Estoque e Doações só para quem cuida da despensa. */
function AbasEquipe() {
  const { usuario } = useDados();
  const despensa = usuario?.podeDespensa ?? false;
  return (
    <Abas.Navigator screenOptions={{ headerShown: false }} tabBar={(props) => <BarraAbas {...props} />}>
      <Abas.Screen name="Inicio" component={InicioScreen} />
      <Abas.Screen name="Acolhidos" component={AcolhidosScreen} />
      <Abas.Screen name="Plantao" component={DiarioScreen} />
      {despensa && <Abas.Screen name="Estoque" component={EstoqueScreen} />}
      {despensa && <Abas.Screen name="Doacoes" component={DoacoesScreen} />}
    </Abas.Navigator>
  );
}

/** Coordenação: Painel · Acolhidos · Plantão · Gestão (Estoque e Doações abrem pela Gestão). */
function AbasCoordenacao() {
  return (
    <Abas.Navigator
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <BarraAbas {...props} escondidas={{ Estoque: "Gestao", Doacoes: "Gestao" }} />}
    >
      <Abas.Screen name="Painel" component={PainelScreen} />
      <Abas.Screen name="Acolhidos" component={AcolhidosScreen} />
      <Abas.Screen name="Plantao" component={DiarioScreen} />
      <Abas.Screen name="Gestao" component={GestaoScreen} />
      <Abas.Screen name="Estoque" component={EstoqueScreen} />
      <Abas.Screen name="Doacoes" component={DoacoesScreen} />
    </Abas.Navigator>
  );
}

export function Rotas() {
  const { usuario, precisaTrocarSenha } = useDados();
  const coordenacao = usuario?.perfil === "coordenacao";

  return (
    <NavigationContainer theme={tema}>
      <Pilha.Navigator screenOptions={{ headerShown: false, animation: "slide_from_right" }}>
        {!usuario ? (
          <>
            <Pilha.Screen name="Login" component={LoginScreen} />
            <Pilha.Screen name="EsqueciSenha" component={EsqueciSenhaScreen} />
          </>
        ) : precisaTrocarSenha ? (
          <Pilha.Screen name="PrimeiroAcesso" component={PrimeiroAcessoScreen} />
        ) : (
          <>
            <Pilha.Screen name="Abas" component={coordenacao ? AbasCoordenacao : AbasEquipe} />
            <Pilha.Screen name="Prontuario" component={ProntuarioScreen} />
            <Pilha.Screen name="RegistroRapido" component={RegistroRapidoScreen} />
            <Pilha.Screen name="NovaEntrada" component={NovaEntradaScreen} />
            {coordenacao && (
              <>
                <Pilha.Screen name="Equipe" component={EquipeScreen} />
                <Pilha.Screen name="Usuario" component={UsuarioScreen} />
                <Pilha.Screen name="NovoUsuario" component={NovoUsuarioScreen} options={{ animation: "slide_from_bottom" }} />
                <Pilha.Screen name="CadastrarAcolhido" component={CadastrarAcolhidoScreen} options={{ animation: "slide_from_bottom" }} />
                <Pilha.Screen name="Relatorios" component={RelatoriosScreen} />
                <Pilha.Screen name="Auditoria" component={AuditoriaScreen} />
                <Pilha.Screen name="Configuracoes" component={ConfiguracoesScreen} />
              </>
            )}
          </>
        )}
      </Pilha.Navigator>
    </NavigationContainer>
  );
}
