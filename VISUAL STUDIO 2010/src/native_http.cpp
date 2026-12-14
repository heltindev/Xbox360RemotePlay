#include <xtl.h>
#include <winsockx.h>
#include "remoteplay_http.h"
#include "remoteplay_media.h"
#include <stdio.h>
#include <string.h>
#include <stdlib.h>

static SOCKET listener = INVALID_SOCKET;
static char authToken[65] = {0};
static BYTE jpeg[1024 * 1024];
static const DWORD ioDeadline = 750;

static bool PrivateAddress(DWORD networkAddress)
{
    DWORD ip = ntohl(networkAddress);
    return (ip >> 24) == 10 || (ip >> 20) == 0xac1 ||
           (ip >> 16) == 0xc0a8;
}
static bool ValidToken(const char* s)
{
    if (!s) return false;
    size_t n = strlen(s);
    if (n < 32 || n > 64) return false;
    for (size_t i=0;i<n;++i) {
        char c=s[i];
        if (!((c>='a'&&c<='z')||(c>='A'&&c<='Z')||
              (c>='0'&&c<='9')||c=='-'||c=='_')) return false;
    }
    return true;
}
static bool WaitSocket(SOCKET s, bool write, DWORD started)
{
    DWORD elapsed=GetTickCount()-started;
    if (elapsed>=ioDeadline) return false;
    DWORD left=ioDeadline-elapsed;
    timeval timeout;
    timeout.tv_sec=left/1000; timeout.tv_usec=(left%1000)*1000;
    fd_set set;
    FD_ZERO(&set); FD_SET(s,&set);
    return select(0,write?NULL:&set,write?&set:NULL,NULL,&timeout)>0;
}
static bool SendAll(SOCKET s,const void* data,int count,DWORD started)
{
    const char* p=(const char*)data;
    while(count>0) {
        if(!WaitSocket(s,true,started)) return false;
        int n=send(s,p,count,0);
        if(n==SOCKET_ERROR && WSAGetLastError()==WSAEWOULDBLOCK) continue;
        if(n<=0) return false;
        p+=n;count-=n;
    }
    return true;
}
static void Reply(SOCKET s,const char* status,const char* mime,
                  const void* data,DWORD size,DWORD started)
{
    char head[384];
    int n=_snprintf(head,sizeof(head),
        "HTTP/1.0 %s\r\nContent-Type: %s\r\nContent-Length: %lu\r\n"
        "Cache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n"
        "Connection: close\r\n\r\n",status,mime,(unsigned long)size);
    if(n>0 && n<(int)sizeof(head) && SendAll(s,head,n,started))
        SendAll(s,data,(int)size,started);
}
static void Json(SOCKET s,const char* status,const char* body,DWORD started)
{
    Reply(s,status,"application/json",body,(DWORD)strlen(body),started);
}
static bool Authorized(const char* request,const char* headerEnd)
{
    const char* p=strstr(request,"\r\n");
    if(!p) return false;
    p+=2;
    bool found=false;
    while(p<headerEnd) {
        const char* end=strstr(p,"\r\n");
        if(!end) return false;
        const char prefix[]="Authorization: Bearer ";
        const size_t length=sizeof(prefix)-1;
        if((size_t)(end-p)>=length && !_strnicmp(p,prefix,length)) {
            if(found) return false;
            size_t n=(size_t)(end-p)-length;
            size_t expected=strlen(authToken);
            if(n!=expected) return false;
            unsigned diff=0;
            for(size_t i=0;i<n;++i) diff|=(unsigned char)(p[length+i]^authToken[i]);
            if(diff) return false;
            found=true;
        }
        p=end+2;
    }
    return found;
}
static void Serve(SOCKET s)
{
    DWORD started=GetTickCount();
    char req[2048]; int used=0; char* end=NULL;
    while(used<(int)sizeof(req)-1) {
        if(!WaitSocket(s,false,started)) return;
        int n=recv(s,req+used,(int)sizeof(req)-1-used,0);
        if(n==SOCKET_ERROR && WSAGetLastError()==WSAEWOULDBLOCK) continue;
        if(n<=0) return;
        used+=n;req[used]=0;
        end=strstr(req,"\r\n\r\n");
        if(end) break;
    }
    if(!end) {Json(s,"431 Request Header Fields Too Large","{}",started);return;}
    if(!Authorized(req,end+2)) {Json(s,"401 Unauthorized","{\"error\":\"Authentication required\"}",started);return;}
    char method[8],path[80],version[16];
    if(sscanf(req,"%7s %79s %15s",method,path,version)!=3 || strcmp(method,"GET")) {
        Json(s,"405 Method Not Allowed","{}",started);return;
    }
    if(!strcmp(path,"/api/status") || !strcmp(path,"/api/frame")) {
        DWORD size=0,w=0,h=0,seq=0;
        HRESULT hr=RemotePlayReadFrame(jpeg,sizeof(jpeg),&size,&w,&h,&seq);
        if(!strcmp(path,"/api/status")) {
            char json[300];
            int n=_snprintf(json,sizeof(json),
                "{\"connected\":%s,\"error\":\"%s\",\"seq\":%lu,"
                "\"width\":%lu,\"height\":%lu,\"capture_ms\":null,"
                "\"fps\":null,\"kbps\":null,\"audio\":false,\"input\":false}",
                hr==S_OK?"true":"false",hr==S_OK?"":"No frame available",
                (unsigned long)seq,(unsigned long)w,(unsigned long)h);
            if(n>0 && n<(int)sizeof(json)) Json(s,"200 OK",json,started);
        } else if(hr==S_OK) Reply(s,"200 OK","image/jpeg",jpeg,size,started);
        else Json(s,"503 Service Unavailable","{\"error\":\"No frame available\"}",started);
    } else Json(s,"404 Not Found","{}",started);
}
RP_API HRESULT RemotePlayHttpOpen(const char* ipv4,WORD port,const char* token)
{
    if(listener!=INVALID_SOCKET || !ipv4 || !port || !ValidToken(token)) return E_INVALIDARG;
    DWORD ip=inet_addr(ipv4);
    if(!PrivateAddress(ip)) return E_INVALIDARG;
    SOCKET s=socket(AF_INET,SOCK_STREAM,IPPROTO_TCP);
    if(s==INVALID_SOCKET) return E_FAIL;
    sockaddr_in addr;
    memset(&addr,0,sizeof(addr));
    addr.sin_family=AF_INET;addr.sin_port=htons(port);addr.sin_addr.s_addr=ip;
    u_long mode=1;
    if(ioctlsocket(s,FIONBIO,&mode)==SOCKET_ERROR ||
       bind(s,(sockaddr*)&addr,sizeof(addr))==SOCKET_ERROR ||
       listen(s,2)==SOCKET_ERROR) {closesocket(s);return E_FAIL;}
    strcpy(authToken,token);listener=s;
    return S_OK;
}
RP_API HRESULT RemotePlayHttpPoll()
{
    if(listener==INVALID_SOCKET) return E_FAIL;
    sockaddr_in remote; int length=sizeof(remote);
    SOCKET client=accept(listener,(sockaddr*)&remote,&length);
    if(client==INVALID_SOCKET)
        return WSAGetLastError()==WSAEWOULDBLOCK?S_FALSE:E_FAIL;
    u_long mode=1;
    if(PrivateAddress(remote.sin_addr.s_addr) &&
       ioctlsocket(client,FIONBIO,&mode)!=SOCKET_ERROR) Serve(client);
    closesocket(client);
    return S_OK;
}
RP_API void RemotePlayHttpClose()
{
    if(listener!=INVALID_SOCKET){closesocket(listener);listener=INVALID_SOCKET;}
    memset(authToken,0,sizeof(authToken));
}
