using System;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Diagnostics;
using System.Reflection;
using System.Security.Cryptography;
using System.Threading;
using System.Runtime.InteropServices;
using System.ComponentModel;

internal sealed class Engine {
    public const string ZipName = "electron-v45.8.3-win32-x64.zip";
    const string Url = "https://github.com/electron/electron/releases/download/v45.8.3/" + ZipName;
    public const long ZipSize = 158593296;
    public static readonly string Local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
    public static readonly string Installed = Path.Combine(Local,"Programs",Product.Name);
    public static readonly string Preview = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),"Vela-03-Preview");
    public static readonly string MainExe = Path.Combine(Installed,"Vela.exe");
    public static Stream Resource(string name) { return Assembly.GetExecutingAssembly().GetManifestResourceStream(name); }
    [DllImport("msi.dll", CharSet=CharSet.Unicode)]
    static extern int MsiQueryProductState(string product);
    public static bool Present {get {return MsiQueryProductState(Product.Code)==5;}}

    public Action<string,string,int> Progress = delegate {};
    public volatile bool Committing;
    public volatile bool Cancelled;
    volatile HttpWebRequest current;
    public void Cancel() {
        if(Committing)return;
        Cancelled=true;
        var req=current;
        if(req!=null)req.Abort();
    }
    void Check() {if(Cancelled)throw new OperationCanceledException();}
    public static string FindZip() {
        try{
            var side=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,ZipName);
            if(File.Exists(side)&&new FileInfo(side).Length==ZipSize)return side;
            string root=Path.Combine(Local,"electron","Cache");
            if(Directory.Exists(root))foreach(var dir in Directory.GetDirectories(root)){
                var file=Path.Combine(dir,ZipName);
                if(File.Exists(file)&&new FileInfo(file).Length==ZipSize)return file;
            }
        }catch(IOException){}catch(UnauthorizedAccessException){}
        return null;
    }
    static string Hash(Stream stream) {
        stream.Position=0;
        using(var sha=SHA256.Create()){
            var h=BitConverter.ToString(sha.ComputeHash(stream)).Replace("-","").ToLowerInvariant();
            stream.Position=0;
            return h;
        }
    }
    public void Download(string dest,bool browser=false) {
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        string address=browser?Payload.Url:Url;
        long length=browser?Payload.Bytes:ZipSize;
        string label=browser?"Загружаем Vela":"Загружаем Chromium";
        long pos=0;
        int previous=-1;
        for(int pass=0;pass<4;pass++){
            Check();
            try{
                var request=WebRequest.CreateHttp(address);
                request.UserAgent="VelaSetup/0.3.2";
                request.Timeout=45000;
                request.ReadWriteTimeout=45000;
                request.AllowAutoRedirect=true;
                request.MaximumAutomaticRedirections=6;
                if(pos>0)request.AddRange(pos);
                current=request;
                Check();
                using(var response=(HttpWebResponse)request.GetResponse()){
                    var uri=response.ResponseUri;
                    if(uri.Scheme!="https" || !(uri.Host=="github.com"||uri.Host.EndsWith(".githubusercontent.com",StringComparison.OrdinalIgnoreCase)))
                        throw new InvalidDataException("Неизвестный источник движка.");
                    if(response.StatusCode==HttpStatusCode.OK)pos=0;
                    else if(response.StatusCode!=HttpStatusCode.PartialContent || !((response.Headers["Content-Range"]??"").StartsWith("bytes "+pos+"-")))
                        throw new InvalidDataException("Сервер вернул неполный архив.");
                    using(var body=response.GetResponseStream())
                    using(var to=new FileStream(dest, pos==0?FileMode.Create:FileMode.Append,FileAccess.Write,FileShare.None)){
                        var buf=new byte[131072];int n;
                        while((n=body.Read(buf,0,buf.Length))>0){
                            Check();
                            if(pos+n>length)throw new InvalidDataException("Размер архива не совпал.");
                            to.Write(buf,0,n);pos+=n;
                            int amount=browser?(int)(pos*7/length):7+(int)(pos*63/length);
                            if(previous!=amount){
                                Progress(label,String.Format("{0:F1} из {1:F1} МБ",pos/1000000.0,length/1000000.0),amount);
                                previous=amount;
                            }
                        }
                    }
                    if(pos==length)return;
                }
            }catch(WebException){Check();}
            catch(IOException){Check();}
            finally {current=null;}
            if(pass<3){Progress("Повторяем загрузку","Проверь подключение к интернету",Math.Max(0,previous));Thread.Sleep(1200);}
        }
        throw new IOException("Не удалось скачать "+(browser?"Vela":"Chromium")+" с GitHub. Проверь интернет и повтори установку.");
    }
    FileStream VerifiedZip(string work){
        var file=FindZip();
#if TEST
        if(ForceOnline)file=null;
#endif
        if(file!=null) {
            Progress("Проверяем движок","Найден локальный архив",12);
            try {
                var s=File.OpenRead(file);
                try {if(Hash(s)==Hashes.Engine)return s;}
                catch{s.Dispose();throw;}
                s.Dispose();
            }catch(UnauthorizedAccessException){}catch(IOException){}
        }
        Check();
        file=Path.Combine(work,ZipName);
        Progress("Загружаем Chromium","Подключаемся к GitHub",7);
        Download(file);Check();
        Progress("Проверяем загрузку","Сверяем контрольную сумму SHA-256",71);
        var stream=File.OpenRead(file);
        try{
            if(Hash(stream)!=Hashes.Engine)throw new InvalidDataException("Проверка движка не пройдена. Попробуй загрузить его снова.");
            return stream;
        }catch{stream.Dispose();throw;}
    }
    void Stage(string work) {
        var dir=Path.Combine(work,"Programs",Product.Name);
        Directory.CreateDirectory(dir);
        var archive=Path.Combine(work,"app.asar.gz");
        Progress("Загружаем Vela","Подключаемся к GitHub",0);
        Download(archive,true);
        Check();
        Directory.CreateDirectory(Path.Combine(dir,"resources"));
        using(var input=File.OpenRead(archive)){
            if(Hash(input)!=Payload.Digest)throw new InvalidDataException("Проверка пакета Vela не пройдена.");
            using(var output=File.Open(Path.Combine(dir,"resources","app.asar"),FileMode.CreateNew,FileAccess.ReadWrite))
            using(var package=new GZipStream(input,CompressionMode.Decompress)){
                package.CopyTo(output);
                if(Hash(output)!=Hashes.App)throw new InvalidDataException("Файлы браузера повреждены.");
            }
        }
        using(var verified=VerifiedZip(work))
        using(var zip=new ZipArchive(verified,ZipArchiveMode.Read)){
            int i=0;
            foreach(var entry in zip.Entries) {
                Check();
                if(entry.FullName=="resources/default_app.asar"||entry.Name=="")continue;
                var path=Path.GetFullPath(Path.Combine(dir,entry.FullName=="electron.exe"?"Vela.exe":entry.FullName));
                if(!path.StartsWith(dir+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new InvalidDataException();
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                using(var src=entry.Open())using(var dest=File.Open(path,FileMode.CreateNew,FileAccess.Write))src.CopyTo(dest);
                Progress("Распаковываем Chromium","Готовим файлы для установки",72+(++i)*10/zip.Entries.Count);
            }
        }
        Check();
        Progress("Готовим Vela","Настраиваем интерфейс и темы",83);
        using(var file=File.Open(Path.Combine(dir,"Vela.exe"),FileMode.Open,FileAccess.ReadWrite,FileShare.None))
        using(var patch=new GZipStream(Resource("brand.gz"),CompressionMode.Decompress))
        using(var r=new BinaryReader(patch)){
            file.SetLength(r.ReadInt32());
            while(true){
                int pos;
                try{pos=r.ReadInt32();}catch(EndOfStreamException){break;}
                int n=r.ReadInt32();
                if(pos<0||n<=0||pos+n>file.Length)throw new InvalidDataException();
                file.Position=pos;file.Write(r.ReadBytes(n),0,n);
            }
            if(Hash(file)!=Hashes.Exe)throw new InvalidDataException("Проверка Vela.exe не пройдена.");
        }
        using(var input=Resource("Vela.msi"))using(var output=File.Create(Path.Combine(work,"Vela.msi")))input.CopyTo(output);
    }
#if TEST
    public bool ForceOnline;
    public string TestLog;
#endif
    public void Run(bool desktop,bool preview) {
        var work=Path.Combine(Path.GetTempPath(),"VelaSetup-"+Guid.NewGuid().ToString("N"));
        foreach(var process in Process.GetProcessesByName("Vela")){
            using(process){
                try {
                    if(String.Equals(process.MainModule.FileName,MainExe,StringComparison.OrdinalIgnoreCase))
                        throw new IOException("Закрой все окна установленной Vela и нажми «Повторить».");
                }catch(Win32Exception){}catch(InvalidOperationException){}
            }
        }
        if(!Present&&Directory.Exists(Installed)&&Directory.GetFileSystemEntries(Installed).Length!=0)
            throw new IOException("Папка установки уже занята. Проверь "+Installed);
        var disk=new DriveInfo(Path.GetPathRoot(Installed));
        if(disk.AvailableFreeSpace<1024L*1024*1024)throw new IOException("Для установки освободи 1 ГБ на диске "+disk.Name);
        Directory.CreateDirectory(work);
        try{
            Stage(work);
            Check();
            Committing=true;
            Check();
            Progress("Устанавливаем Vela","Создаём ярлыки и регистрируем приложение",90);
            string args="/i \""+Path.Combine(work,"Vela.msi")+"\" /qn /norestart USEPREVIEW="+(preview?"1":"0")+" DESKTOPICON="+(desktop?"1":"0");
            if(Present)args+=" REINSTALL=ALL REINSTALLMODE=vamus";
#if TEST
            if(TestLog!=null)args+=" /L*v \""+TestLog+"\"";
#endif
            using(var p=Process.Start(new ProcessStartInfo(Path.Combine(Environment.SystemDirectory,"msiexec.exe"),args){
                UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=work})){
                p.WaitForExit();
                if(p.ExitCode==1618)throw new IOException("Дождись завершения другой установки Windows.");
                if(p.ExitCode!=0&&p.ExitCode!=3010)throw new IOException("Windows не удалось установить Vela. Код "+p.ExitCode+".");
            }
            if(!File.Exists(MainExe)||!File.Exists(Path.Combine(Installed,"resources","app.asar")))throw new IOException("Windows не нашла установленные файлы Vela.");
            Progress("Установка завершена","Браузер готов к запуску",100);
        }finally{
            try{if(Directory.Exists(work))Directory.Delete(work,true);}catch(IOException){}catch(UnauthorizedAccessException){}
        }
    }
}
