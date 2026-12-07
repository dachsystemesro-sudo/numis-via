using System;
using System.IO;
using System.Text;
using System.Linq;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using Windows.Media.Ocr;
using Windows.Globalization;
using Windows.Graphics.Imaging;
using Windows.Storage.Streams;
using Windows.Foundation;
using System.Threading;
using System.Runtime.InteropServices;

// Uses only the installed Windows OCR capability. No language installation,
// networking, package registration, policy changes or archive access.
public static class OfflineWindowsOcr {
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]static extern int GetCurrentPackageFullName(ref uint length,StringBuilder name);
 static bool HasPackageIdentity(){uint length=0;return GetCurrentPackageFullName(ref length,null)==122;}
 static readonly JavaScriptSerializer JSON=new JavaScriptSerializer(){MaxJsonLength=24*1024*1024};
 static void Output(object value){using(var w=new StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false))){w.WriteLine(JSON.Serialize(value));}}
 static T Await<T>(IAsyncOperation<T> operation){var info=(IAsyncInfo)operation;var until=DateTime.UtcNow.AddSeconds(25);try{while(info.Status==AsyncStatus.Started){if(DateTime.UtcNow>until){info.Cancel();throw new Exception("ocr_timeout");}Thread.Sleep(10);}if(info.Status!=AsyncStatus.Completed)throw new Exception("windows_ocr_operation_failed");return operation.GetResults();}finally{info.Close();}}
 [STAThread]public static int Main(string[] args){try{
  var langs=OcrEngine.AvailableRecognizerLanguages.Select(l=>l.LanguageTag).ToArray();
  if(args.Length==1&&args[0]=="--probe"){Output(new {available=langs.Length>0&&HasPackageIdentity(),installed_languages=langs,supported_package_identity=HasPackageIdentity(),max_dimension=OcrEngine.MaxImageDimension,provider="windows-media-ocr",external_calls=0});return 0;}
  if(args.Length!=1||args[0]!="--recognize")throw new Exception("ocr_mode_invalid");
  if(!HasPackageIdentity())throw new Exception("windows_ocr_package_identity_required");
  string line=Console.ReadLine();if(line==null||line.Length>20*1024*1024)throw new Exception("ocr_input_limit");
  var request=JSON.Deserialize<Dictionary<string,object>>(line);byte[] bytes=Convert.FromBase64String(Convert.ToString(request["png_base64"]));if(bytes.Length>12*1024*1024)throw new Exception("ocr_input_limit");
  string lang=langs.FirstOrDefault(l=>l=="en-US")??langs.FirstOrDefault(l=>l=="sk-SK")??langs.FirstOrDefault();if(lang==null)throw new Exception("windows_ocr_language_unavailable");
  var engine=OcrEngine.TryCreateFromLanguage(new Language(lang));if(engine==null)throw new Exception("windows_ocr_unavailable");
  using(var stream=new InMemoryRandomAccessStream()){
   using(var writer=new DataWriter(stream.GetOutputStreamAt(0))){writer.WriteBytes(bytes);Await<uint>(writer.StoreAsync());}
   stream.Seek(0);var decoder=Await(BitmapDecoder.CreateAsync(stream));if(decoder.PixelWidth>3200||decoder.PixelHeight>3200)throw new Exception("ocr_dimension_limit");
   using(var bitmap=Await(decoder.GetSoftwareBitmapAsync(BitmapPixelFormat.Bgra8,BitmapAlphaMode.Ignore))){
    var result=Await(engine.RecognizeAsync(bitmap));var words=new List<object>();
    foreach(var row in result.Lines)foreach(var word in row.Words){var r=word.BoundingRect;words.Add(new {text=word.Text,x=r.X,y=r.Y,width=r.Width,height=r.Height,score=(double?)null});}
    Output(new {provider="windows-media-ocr",language=lang,words=words,text_angle=result.TextAngle,external_calls=0,confidence_available=false});return 0;
   }
  }
 }catch(Exception e){Output(new {available=false,error=e.Message.StartsWith("ocr_")||e.Message.StartsWith("windows_ocr_")?e.Message:"windows_ocr_failed",external_calls=0});return 1;}}
}
