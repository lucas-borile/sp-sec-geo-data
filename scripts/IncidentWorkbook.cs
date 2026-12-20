using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Xml;
using System.Web.Script.Serialization;

public static class IncidentWorkbook {
    public class PointRecord {
        public int Lat, Lon, Bairro; public ushort Day, City, District, Archives, Nature, Time; public List<ushort> ExtraNatures; public bool Conflict, TimeConflict;
    }
    public class District {
        public string Name, Code; public double MinX=180,MinY=90,MaxX=-180,MaxY=-90;
        public List<List<double[]>> Polygons = new List<List<double[]>>();
    }
    public class BuildReport {
        public long Rows, MissingIdentity, InvalidDate, OutsidePeriod, MissingLocation, OutsideBounds, InvalidMunicipality, Duplicates, Conflicts;
        public int Points, UniqueCandidates, MonthCount;
        public long AfterCoverageBOs, InvalidStatisticsRows;
        public int WithTime, WithoutTime, ConflictingTimeBOs;
        public string CoverageEnd;
        public Dictionary<string,int[]> StatisticsMonths = new Dictionary<string,int[]>();
        public Dictionary<string,long> RowsByArchive = new Dictionary<string,long>();
        public Dictionary<string,int> MonthlyPoints = new Dictionary<string,int>();
        public Dictionary<string,int> Exclusions = new Dictionary<string,int>();
        public List<string> Natures = new List<string>();
        public List<ushort[]> NatureSets = new List<ushort[]>();
        public List<string> Bairros = new List<string>{"Não informado"};
        public List<Dictionary<string,object>> Districts = new List<Dictionary<string,object>>();
        public List<string> Cities = new List<string>();
    }
    static string Normalize(string value) {
        if (String.IsNullOrWhiteSpace(value) || value.Trim().Equals("NULL",StringComparison.OrdinalIgnoreCase)) return "";
        var output=new StringBuilder();
        foreach(char c in value.Normalize(NormalizationForm.FormD)) if (CharUnicodeInfo.GetUnicodeCategory(c)!=UnicodeCategory.NonSpacingMark && Char.IsLetterOrDigit(c)) output.Append(Char.ToUpperInvariant(c));
        return output.ToString();
    }
    public static bool ValidCoordinate(double lat,double lon) { return !Double.IsNaN(lat) && !Double.IsNaN(lon) && lat>=-25.4 && lat<=-19.7 && lon>=-53.2 && lon<=-44.0; }
    public static DateTime? ParseDate(string value) {
        double number; DateTime parsed;
        if (Double.TryParse(value,NumberStyles.Float,CultureInfo.InvariantCulture,out number)) {
            try { return DateTime.FromOADate(number).Date; } catch { return null; }
        }
        if (DateTime.TryParseExact(value,new[]{"dd/MM/yyyy","yyyy-MM-dd","dd/MM/yyyy HH:mm:ss","yyyy-MM-ddTHH:mm:ss"},CultureInfo.InvariantCulture,DateTimeStyles.None,out parsed)) return parsed.Date;
        return null;
    }
    public static int ParseMinute(string value,string period) {
        string label=Normalize(period);
        if(label.Contains("INCERT")||label.Contains("NAOINFORM")||label.Contains("INDETERMIN"))return -1;
        if(String.IsNullOrWhiteSpace(value))return -1;
        double numeric;int minute;
        if(Double.TryParse(value,NumberStyles.Float,CultureInfo.InvariantCulture,out numeric)) {
            if(Double.IsNaN(numeric)||Double.IsInfinity(numeric)||numeric<0||numeric>=1)return -1;
            minute=Math.Min(1439,(int)Math.Floor(numeric*1440+1e-7));
        } else {
            TimeSpan time;
            if(!TimeSpan.TryParseExact(value.Trim(),new[]{@"h\:mm",@"hh\:mm",@"h\:mm\:ss",@"hh\:mm\:ss"},CultureInfo.InvariantCulture,out time)||time.TotalMinutes<0||time.TotalMinutes>=1440)return -1;
            minute=(int)time.TotalMinutes;
        }
        // A bare midnight may be a source placeholder; retain it only with a declared period.
        return minute==0&&label==""?-1:minute;
    }
    static double[] Pair(object value) { var pair=(object[])value; return new[]{Convert.ToDouble(pair[0]),Convert.ToDouble(pair[1])}; }
    static List<District> ReadDistricts(string path,BuildReport report) {
        var serializer=new JavaScriptSerializer{MaxJsonLength=Int32.MaxValue};
        var geo=(Dictionary<string,object>)serializer.DeserializeObject(File.ReadAllText(path));
        var result=new List<District>();
        foreach(Dictionary<string,object> feature in (object[])geo["features"]) {
            var properties=(Dictionary<string,object>)feature["properties"];
            var district=new District { Name=(string)properties["nm_distrito_municipal"],Code=(string)properties["cd_distrito_municipal"] };
            var geometry=(Dictionary<string,object>)feature["geometry"];
            var coordinates=(object[])geometry["coordinates"];
            object[] polygons=(string)geometry["type"]=="Polygon" ? new object[]{coordinates} : coordinates;
            foreach(object[] polygon in polygons) {
                var rings=new List<double[]>();
                // All rings are preserved; even-odd tests handle holes.
                foreach(object[] ring in polygon) {
                    foreach(var value in ring) {
                        var point=Pair(value); rings.Add(point);
                        district.MinX=Math.Min(district.MinX,point[0]); district.MaxX=Math.Max(district.MaxX,point[0]);
                        district.MinY=Math.Min(district.MinY,point[1]); district.MaxY=Math.Max(district.MaxY,point[1]);
                    }
                    rings.Add(null);
                }
                district.Polygons.Add(rings);
            }
            result.Add(district);
            report.Districts.Add(new Dictionary<string,object>{{"name",district.Name},{"code",district.Code}});
        }
        return result;
    }
    static bool Contains(District d,double x,double y) {
        if(x<d.MinX||x>d.MaxX||y<d.MinY||y>d.MaxY) return false;
        foreach(var polygon in d.Polygons) {
            bool inside=false; double[] previous=null;
            foreach(var point in polygon) {
                if(point==null){previous=null;continue;}
                if(previous!=null && (point[1]>y)!=(previous[1]>y) && x<(previous[0]-point[0])*(y-point[1])/(previous[1]-point[1])+point[0]) inside=!inside;
                previous=point;
            }
            if(inside)return true;
        }
        return false;
    }
    public static BuildReport Build(string[] paths,string[] cityCodes,string districtPath,string outputDirectory,int endYear=2023,bool requireStatistics=false) {
        if(paths.Length>16)throw new InvalidDataException("Archive mask supports at most 16 source files");
        var report=new BuildReport(); report.Cities.AddRange(cityCodes);
        var cityMap=new Dictionary<string,ushort>(); for(int i=0;i<cityCodes.Length;i++)cityMap.Add(cityCodes[i],(ushort)i);
        var districts=ReadDistricts(districtPath,report);
        var records=new Dictionary<string,PointRecord>(StringComparer.Ordinal);
        var natureMap=new Dictionary<string,int>(StringComparer.Ordinal);
        var bairroMap=new Dictionary<string,int>(StringComparer.Ordinal);
        var epoch=new DateTime(2022,1,1); var end=new DateTime(endYear+1,1,1);
        int lastStatisticsMonth=-1;
        var identityPrefixes=new Dictionary<string,string>(StringComparer.Ordinal);
        for(int archive=0;archive<paths.Length;archive++) using(var zip=ZipFile.OpenRead(paths[archive])) {
            var shared=Shared(zip); long archiveRows=0;
            var statisticsMonths=new SortedSet<int>();
            Console.WriteLine("Reading "+Path.GetFileName(paths[archive]));
            foreach(var entry in zip.Entries) {
                if(!entry.FullName.StartsWith("xl/worksheets/sheet")||!entry.FullName.EndsWith(".xml"))continue;
                Dictionary<string,int> columns=null;
                foreach(var row in Rows(entry,shared)) {
                    if(columns==null) {
                        if(row[0]!="NOME_DEPARTAMENTO")break;
                        columns=new Dictionary<string,int>(); for(int c=0;c<row.Length;c++)if(!String.IsNullOrEmpty(row[c]))columns[row[c]]=c;
                        // SSP renamed the registration municipality column in 2023.
                        if(!columns.ContainsKey("CIDADE") && columns.ContainsKey("NOME_MUNICIPIO"))columns.Add("CIDADE",columns["NOME_MUNICIPIO"]);
                        if(!columns.ContainsKey("CD_IBGE") && columns.ContainsKey("COD IBGE"))columns.Add("CD_IBGE",columns["COD IBGE"]);
                        foreach(string required in new[]{"NUM_BO","ANO_BO","NOME_DELEGACIA","CIDADE","DATA_OCORRENCIA_BO","LATITUDE","LONGITUDE","CD_IBGE","NATUREZA_APURADA","BAIRRO"}) if(!columns.ContainsKey(required))throw new InvalidDataException("Missing column "+required);
                        if(requireStatistics && (!columns.ContainsKey("MES_ESTATISTICA")||!columns.ContainsKey("ANO_ESTATISTICA")))throw new InvalidDataException("Missing statistical coverage columns");
                        continue;
                    }
                    report.Rows++; archiveRows++;
                    if(archiveRows%250000==0)Console.WriteLine("Rows: "+archiveRows);
                    if(columns.ContainsKey("MES_ESTATISTICA")&&columns.ContainsKey("ANO_ESTATISTICA")) {
                        int statMonth,statYear;
                        if(Int32.TryParse(row[columns["MES_ESTATISTICA"]],out statMonth)&&Int32.TryParse(row[columns["ANO_ESTATISTICA"]],out statYear)&&statMonth>=1&&statMonth<=12&&statYear>=2022&&statYear<=endYear){
                            int index=(statYear-2022)*12+statMonth-1;statisticsMonths.Add(index);lastStatisticsMonth=Math.Max(lastStatisticsMonth,index);
                        }else report.InvalidStatisticsRows++;
                    }
                    string number=row[columns["NUM_BO"]],year=row[columns["ANO_BO"]],station=row[columns["NOME_DELEGACIA"]];
                    string numberKey=Normalize(number);
                    if(numberKey==""||Normalize(year)==""||Normalize(station)==""){report.MissingIdentity++;continue;}
                    var date=ParseDate(row[columns["DATA_OCORRENCIA_BO"]]);
                    if(!date.HasValue){report.InvalidDate++;continue;}
                    if(date.Value<epoch||date.Value>=end){report.OutsidePeriod++;continue;}
                    double latitude,longitude;
                    if(!Double.TryParse(row[columns["LATITUDE"]],NumberStyles.Float,CultureInfo.InvariantCulture,out latitude)||!Double.TryParse(row[columns["LONGITUDE"]],NumberStyles.Float,CultureInfo.InvariantCulture,out longitude)||latitude==0||longitude==0){report.MissingLocation++;continue;}
                    if(!ValidCoordinate(latitude,longitude)){report.OutsideBounds++;continue;}
                    ushort city; string code=row[columns["CD_IBGE"]];
                    if(code==null||!cityMap.TryGetValue(code,out city)){report.InvalidMunicipality++;continue;}
                    string nature=(row[columns["NATUREZA_APURADA"]]??"Não informada").Trim();
                    int natureIndex; if(!natureMap.TryGetValue(nature,out natureIndex)){natureIndex=report.Natures.Count;if(natureIndex>=65535)throw new InvalidDataException("Nature catalog overflow");natureMap.Add(nature,natureIndex);report.Natures.Add(nature);}
                    string bairro=row[columns["BAIRRO"]]; string bairroKey=Normalize(bairro); int bairroIndex=0;
                    if(bairroKey!="") {
                        string key=code+"|"+bairroKey;
                        if(!bairroMap.TryGetValue(key,out bairroIndex)){bairroIndex=report.Bairros.Count;bairroMap.Add(key,bairroIndex);report.Bairros.Add(bairro.Trim());}
                    }
                    int lat=(int)Math.Round(latitude*1000000),lon=(int)Math.Round(longitude*1000000);ushort day=(ushort)(date.Value-epoch).Days;
                    string prefixKey=row[columns["CIDADE"]]+"|"+station+"|"+year,prefix;
                    if(!identityPrefixes.TryGetValue(prefixKey,out prefix)){prefix=Normalize(row[columns["CIDADE"]])+"|"+Normalize(station)+"|"+year+"|";identityPrefixes.Add(prefixKey,prefix);}
                    string identity=prefix+numberKey;
                    string clock=columns.ContainsKey("HORA_OCORRENCIA_BO")?row[columns["HORA_OCORRENCIA_BO"]]:null;
                    string period=columns.ContainsKey("DESCR_PERIODO")?row[columns["DESCR_PERIODO"]]:columns.ContainsKey("DESC_PERIODO")?row[columns["DESC_PERIODO"]]:null;
                    int minute=ParseMinute(clock,period);ushort encodedTime=(ushort)(minute+1);
                    PointRecord existing;
                    if(records.TryGetValue(identity,out existing)) {
                        report.Duplicates++;existing.Archives|=(ushort)(1<<archive);
                        if(existing.Nature!=natureIndex){if(existing.ExtraNatures==null)existing.ExtraNatures=new List<ushort>();if(!existing.ExtraNatures.Contains((ushort)natureIndex))existing.ExtraNatures.Add((ushort)natureIndex);}
                        if(existing.Day!=day||Math.Abs(existing.Lat-lat)>10||Math.Abs(existing.Lon-lon)>10||existing.City!=city)existing.Conflict=true;
                        if(!existing.TimeConflict&&encodedTime>0){if(existing.Time==0)existing.Time=encodedTime;else if(existing.Time!=encodedTime){existing.Time=0;existing.TimeConflict=true;}}
                        continue;
                    }
                    ushort district=0;
                    if(code=="3550308")for(int d=0;d<districts.Count;d++)if(Contains(districts[d],longitude,latitude)){district=(ushort)(d+1);break;}
                    records.Add(identity,new PointRecord{Lat=lat,Lon=lon,Day=day,City=city,Nature=(ushort)natureIndex,Bairro=bairroIndex,District=district,Archives=(ushort)(1<<archive),Time=encodedTime});
                }
            }
            report.RowsByArchive.Add(Path.GetFileName(paths[archive]),archiveRows);
            if(requireStatistics&&statisticsMonths.Count==0)throw new InvalidDataException("No statistical month found in "+paths[archive]);
            var observed=new int[statisticsMonths.Count];statisticsMonths.CopyTo(observed);report.StatisticsMonths.Add(Path.GetFileName(paths[archive]),observed);
        }
        report.MonthCount=lastStatisticsMonth>=0?lastStatisticsMonth+1:(endYear-2022+1)*12;
        report.CoverageEnd=epoch.AddMonths(report.MonthCount).AddDays(-1).ToString("yyyy-MM-dd",CultureInfo.InvariantCulture);
        Directory.CreateDirectory(outputDirectory);
        var writers=new Dictionary<int,BinaryWriter>(); var streams=new Dictionary<int,MemoryStream>();
        var natureSets=new Dictionary<string,ushort>();
        try {
            for(int month=0;month<report.MonthCount;month++){var stream=new MemoryStream();streams.Add(month,stream);writers.Add(month,new BinaryWriter(stream));}
            report.UniqueCandidates=records.Count;
            foreach(var record in records.Values) {
                if(record.Conflict){report.Conflicts++;continue;}
                var date=epoch.AddDays(record.Day);int month=(date.Year-2022)*12+date.Month-1;
                if(month>=report.MonthCount){report.AfterCoverageBOs++;continue;}
                var writer=writers[month];
                var natures=new List<ushort>{record.Nature};if(record.ExtraNatures!=null)natures.AddRange(record.ExtraNatures);natures.Sort();
                string setKey=String.Join(",",natures);ushort setId;
                if(!natureSets.TryGetValue(setKey,out setId)){if(report.NatureSets.Count>=65535)throw new InvalidDataException("Nature set catalog overflow");setId=(ushort)report.NatureSets.Count;natureSets.Add(setKey,setId);report.NatureSets.Add(natures.ToArray());}
                writer.Write(record.Lat);writer.Write(record.Lon);writer.Write(record.Day);writer.Write(record.City);writer.Write(setId);writer.Write(record.District);writer.Write(record.Bairro);writer.Write(record.Archives);writer.Write(record.Time);
                if(record.Time>0)report.WithTime++;else report.WithoutTime++;if(record.TimeConflict)report.ConflictingTimeBOs++;
                report.Points++;
            }
            foreach(var pair in streams) {
                string month=epoch.AddMonths(pair.Key).ToString("yyyy-MM",CultureInfo.InvariantCulture);var bytes=pair.Value.ToArray();
                report.MonthlyPoints.Add(month,bytes.Length/24);
                File.WriteAllText(Path.Combine(outputDirectory,month+".js"),"window.SP_INCIDENT_CHUNKS=window.SP_INCIDENT_CHUNKS||{};window.SP_INCIDENT_CHUNKS['"+month+"']='"+Convert.ToBase64String(bytes)+"';",new UTF8Encoding(false));
            }
        } finally {foreach(var writer in writers.Values)writer.Dispose();foreach(var stream in streams.Values)stream.Dispose();}
        return report;
    }
    static readonly XmlReaderSettings Settings = new XmlReaderSettings { IgnoreWhitespace = true, DtdProcessing = DtdProcessing.Prohibit };
    static List<string> Shared(ZipArchive zip) {
        var values = new List<string>();
        var entry = zip.GetEntry("xl/sharedStrings.xml");
        if (entry == null) return values;
        using (var stream = entry.Open()) using (var xml = XmlReader.Create(stream, Settings)) {
            while (xml.Read()) if (xml.NodeType == XmlNodeType.Element && xml.LocalName == "si") {
                var value = new StringBuilder();
                using (var part = xml.ReadSubtree()) while (part.Read())
                    if (part.NodeType == XmlNodeType.Element && part.LocalName == "t") value.Append(part.ReadElementContentAsString());
                values.Add(value.ToString());
            }
        }
        return values;
    }
    public static IEnumerable<string[]> Rows(ZipArchiveEntry entry, List<string> shared) {
        using (var stream = entry.Open()) using (var xml = XmlReader.Create(stream, Settings)) {
            string[] row = null; int column = -1; string type = null;
            while (xml.Read()) {
                if (xml.NodeType == XmlNodeType.Element && xml.LocalName == "row") row = new string[64];
                else if (row != null && xml.NodeType == XmlNodeType.Element && xml.LocalName == "c") {
                    string reference = xml.GetAttribute("r"); column = 0;
                    foreach (char c in reference) { if (c < 'A' || c > 'Z') break; column = column * 26 + c - 'A' + 1; }
                    column--; type = xml.GetAttribute("t");
                } else if (row != null && column >= 0 && column < row.Length && xml.NodeType == XmlNodeType.Element && (xml.LocalName == "v" || xml.LocalName == "t")) {
                    string value = xml.ReadElementContentAsString();
                    if (type == "s") { int index; if (Int32.TryParse(value,out index) && index >= 0 && index < shared.Count) value = shared[index]; }
                    row[column] = value;
                } else if (xml.NodeType == XmlNodeType.EndElement && xml.LocalName == "row" && row != null) { yield return row; row = null; }
            }
        }
    }
    public static string Inspect(string path) {
        var output = new StringBuilder();
        using (var zip = ZipFile.OpenRead(path)) {
            var shared = Shared(zip);
            foreach (var entry in zip.Entries) {
                if (!entry.FullName.StartsWith("xl/worksheets/sheet") || !entry.FullName.EndsWith(".xml")) continue;
                output.AppendLine(entry.FullName);
                int count = 0;
                foreach (var row in Rows(entry, shared)) {
                    for (int i=0;i<row.Length;i++) if (!String.IsNullOrEmpty(row[i])) output.Append(i).Append('=').Append(row[i]).Append(" | ");
                    output.AppendLine();
                    if (++count == 3) break;
                }
            }
        }
        return output.ToString();
    }
    public static int AuditChunk(string path,int month,int cityCount,int natureSetCount,int bairroCount,int districtCount,int archiveMask=3) {
        string text=File.ReadAllText(path);int start=text.LastIndexOf("='")+2,end=text.LastIndexOf("';");
        if(start<2||end<start)throw new InvalidDataException("Invalid chunk wrapper");
        byte[] bytes=Convert.FromBase64String(text.Substring(start,end-start));
        if(bytes.Length%24!=0)throw new InvalidDataException("Invalid point stride");
        using(var stream=new MemoryStream(bytes))using(var reader=new BinaryReader(stream))for(int i=0;i<bytes.Length/24;i++) {
            double lat=reader.ReadInt32()/1e6,lon=reader.ReadInt32()/1e6;int day=reader.ReadUInt16(),city=reader.ReadUInt16(),nature=reader.ReadUInt16(),district=reader.ReadUInt16();uint bairro=reader.ReadUInt32();int archive=reader.ReadUInt16(),reserved=reader.ReadUInt16();
            DateTime date=new DateTime(2022,1,1).AddDays(day);
            if(!ValidCoordinate(lat,lon)||(date.Year-2022)*12+date.Month-1!=month||city>=cityCount||nature>=natureSetCount||bairro>=bairroCount||district>districtCount||archive<1||(archive&~archiveMask)!=0||reserved>1440)throw new InvalidDataException("Invalid point in "+path);
        }
        return bytes.Length/24;
    }
}
