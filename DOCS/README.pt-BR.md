# Xbox360RemotePlay — Português

Protótipo experimental de Remote Play para Xbox 360 RGH/JTAG. O objetivo final é transmitir vídeo, áudio e controles diretamente pelo navegador, sem placa de captura e sem PC intermediário.

## Critério obrigatório para lançamento

O Xbox deve servir a interface, autenticar o navegador e processar vídeo,
áudio e comandos com o PC de desenvolvimento desligado. A etapa 01 ainda
registra a inicialização e solicita uma notificação após 10 segundos. Não ative o carregamento automático antes de
verificar a compatibilidade do módulo e a recuperação descritas em BUILD.md.

## Laboratório opcional no Windows

1. Ligue seu Xbox 360 e confirme o IP atual e o funcionamento do XBDM na rede local.
2. Na pasta do repositório, execute:

```powershell
python -m pip install -r GATEWAY/requirements.txt
python GATEWAY/server.py --ip 192.168.1.50 --height 240 --fps 15
```

Substitua o IP de exemplo pelo endereço real do seu console. Abra http://127.0.0.1:8765 no PC e insira o token exibido no terminal. Para experimentar controle remoto, utilize a opção --controller com um slot livre (0 a 3). Não substitua um controle físico em uso.

O XEX da etapa 01 registra a inicialização e solicita uma notificação após 10 segundos. O servidor experimental roda no PC e usa o XDK instalado. O áudio ao vivo e o servidor dentro do XEX ainda não estão implementados. Não exponha o XBDM na internet.

Consulte [STATUS.md](STATUS.md) para o estado real de cada etapa.
