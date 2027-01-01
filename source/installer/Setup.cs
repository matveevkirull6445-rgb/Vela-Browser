using System;
using System.IO;
using System.Windows;
using System.Windows.Markup;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Input;
using System.Reflection;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
[assembly:AssemblyTitle("Установка Vela")]
[assembly:AssemblyCompany("Vela")]
[assembly:AssemblyProduct("Vela Browser")]
[assembly:AssemblyVersion("0.3.2.0")]
[assembly:AssemblyFileVersion("0.3.2.0")]
sealed class Setup {
    Window win;
    Button primary,cancel,close;
    CheckBox desktop,preview;
    TextBlock heading,detail,percent;
    StackPanel meter,choices;
    Border fill;
    Engine engine;
    bool done,busy,usePreview;
    T Get<T>(string name) where T:class {return (T)win.FindName(name);}
    static BitmapImage LoadCover(){
        using(var stream=Engine.Resource("cover.jpg")){
            var image=new BitmapImage();
            image.BeginInit();
            image.CacheOption=BitmapCacheOption.OnLoad;
            image.StreamSource=stream;
            image.EndInit();
            image.Freeze();
            return image;
        }
    }
    Setup(){
        using(var input=Engine.Resource("Setup.xaml"))win=(Window)XamlReader.Load(input);
        Get<Image>("Cover").Source=LoadCover();
        Get<Grid>("Hero").MouseLeftButtonDown+=(s,e)=>{if(e.ButtonState==MouseButtonState.Pressed)win.DragMove();};
        primary=Get<Button>("Primary");
        cancel=Get<Button>("CancelBtn");close=Get<Button>("CloseBtn");
        desktop=Get<CheckBox>("Desktop");preview=Get<CheckBox>("Preview");
        choices=Get<StackPanel>("Choices");meter=Get<StackPanel>("Meter");
        heading=Get<TextBlock>("Heading");detail=Get<TextBlock>("Detail");percent=Get<TextBlock>("Percent");fill=Get<Border>("Fill");
        bool existing=File.Exists(Path.Combine(Engine.Preview,"profile.json"));
        bool cached=Engine.FindZip()!=null;
#if PREVIEW
        existing=false;cached=false;
#endif
        preview.IsChecked=existing;
        if(!existing)preview.Visibility=Visibility.Collapsed;
        detail.Text=(cached?"С GitHub загрузится пакет Vela (3,7 МБ). Движок уже есть на компьютере.":"С GitHub загрузятся Vela и Chromium (162,3 МБ).")+"\nПосле установки браузер займёт около 380 МБ на диске.";
        if(Engine.Present){primary.Content="Восстановить";heading.Text="Восстановление Vela";}
        close.Click+=(s,e)=>win.Close();
        cancel.Click+=(s,e)=>win.Close();
        win.PreviewKeyDown+=(s,e)=>{if(e.Key==Key.Escape)win.Close();};
        win.Closing+=(s,e)=>{
            if(!busy)return;
            e.Cancel=true;
            if(engine.Committing)return;
            engine.Cancel();
            cancel.IsEnabled=close.IsEnabled=false;
            heading.Text="Отменяем установку";
        };
        primary.Click+=(s,e)=>{if(done)Launch();else Start();};
    }
    void Launch(){
        try{
            Process.Start(new ProcessStartInfo(Engine.MainExe,usePreview?"--user-data-dir=\""+Engine.Preview+"\"":""){WorkingDirectory=Engine.Installed,UseShellExecute=false});
            win.Close();
        }catch(Exception e){heading.Text="Не удалось открыть Vela";detail.Text=e.Message;}
    }
    void Report(string h,string d,int n){
        win.Dispatcher.Invoke(new Action(()=>{
            if(engine.Cancelled)return;
            heading.Text=h;detail.Text=d;
            fill.Width=554*n/100.0;
            percent.Text=n+" %";
            if(engine.Committing)cancel.IsEnabled=close.IsEnabled=false;
        }));
    }
    async void Start(){
        if(busy)return;
        usePreview=preview.IsChecked==true;
        var shortcut=desktop.IsChecked==true;
        engine=new Engine();
        engine.Progress=Report;
        choices.Visibility=primary.Visibility=Visibility.Collapsed;
        meter.Visibility=Visibility.Visible;fill.Width=0;
        busy=true;
        try{
            await Task.Run(()=>engine.Run(shortcut,usePreview));
            done=true;
            heading.Text="Vela установлена";
            detail.Text="Браузер доступен в меню «Пуск»"+(shortcut?" и на рабочем столе.":".")+"\nНажми «Открыть Vela», чтобы начать.";
            primary.Content="Открыть Vela";cancel.Content="Закрыть";
        }catch(Exception e){
            if(engine.Cancelled){busy=false;win.Close();return;}
            heading.Text="Установка приостановлена";
            detail.Text=e.Message;
            primary.Content="Повторить";
        }finally{
            busy=false;
            close.IsEnabled=cancel.IsEnabled=true;
            primary.Visibility=Visibility.Visible;
            meter.Visibility=Visibility.Collapsed;
        }
    }
    [STAThread]
    static int Main(){
        try{
            using(var mutex=new Mutex(false,@"Local\VelaInstaller.0.3.2")){
                bool first;
                try{first=mutex.WaitOne(0);}catch(AbandonedMutexException){first=true;}
                if(!first){MessageBox.Show("Установщик Vela уже открыт.","Vela");return 0;}
                var app=new Application();
                var setup=new Setup();
#if PREVIEW
                var win=setup.win;
                var content=(FrameworkElement)win.Content;
                content.Measure(new Size(win.Width,win.Height));content.Arrange(new Rect(0,0,win.Width,win.Height));content.UpdateLayout();
                var picture=new RenderTargetBitmap(616,432,96,96,PixelFormats.Pbgra32);
                picture.Render(content);
                var encoder=new PngBitmapEncoder();encoder.Frames.Add(BitmapFrame.Create(picture));
                using(var fs=File.Create("work/installer/screen.png"))encoder.Save(fs);
                return 0;
#else
                return app.Run(setup.win);
#endif
            }
        }catch(Exception e){
#if PREVIEW
            File.WriteAllText("work/installer/preview.err",e.ToString());
#else
            MessageBox.Show(e.Message,"Установка Vela",MessageBoxButton.OK,MessageBoxImage.Error);
#endif
            return 1;
        }
    }
}
