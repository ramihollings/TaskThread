#import <AVFoundation/AVFoundation.h>
#import <React/RCTBridgeModule.h>
#import <React/RCTInvalidating.h>
#import <fcntl.h>
#import <unistd.h>
#import <errno.h>
#import <math.h>

static NSError *TTAudioError(NSString *message) {
  return [NSError errorWithDomain:@"TaskThread.AudioNormalizer" code:1
                        userInfo:@{NSLocalizedDescriptionKey: message}];
}
static BOOL TTWrite(int fd, const void *bytes, size_t length, NSError **error) {
  const uint8_t *cursor = (const uint8_t *)bytes;
  while (length) {
    ssize_t written = write(fd, cursor, length);
    if (written < 0 && errno == EINTR) continue;
    if (written <= 0) { if (error) *error = TTAudioError(@"Cannot write imported audio. Check available storage."); return NO; }
    cursor += written; length -= written;
  }
  return YES;
}
static void TTLE(uint8_t *bytes, uint64_t value, unsigned count) {
  for (unsigned i = 0; i < count; i++) bytes[i] = (uint8_t)(value >> (8 * i));
}

// The writer owns only its O_EXCL-created files, never the caller's directory.
@interface TTNormalizedWavWriter : NSObject
@property(nonatomic, readonly) NSMutableArray<NSString *> *paths;
@property(nonatomic, readonly) uint64_t totalSamples;
- (instancetype)initWithDirectory:(NSString *)directory;
- (BOOL)append:(const void *)bytes length:(NSUInteger)length error:(NSError **)error;
- (BOOL)finish:(NSError **)error;
- (BOOL)abort:(NSError **)error;
@end

@implementation TTNormalizedWavWriter {
  NSString *_directory;
  NSString *_token;
  int _fd;
  uint64_t _segmentSamples;
}
- (instancetype)initWithDirectory:(NSString *)directory {
  if ((self = [super init])) {
    _directory = directory; _token = NSUUID.UUID.UUIDString; _fd = -1;
    _paths = [NSMutableArray array];
  }
  return self;
}
- (BOOL)openSegment:(NSError **)error {
  NSString *path = [_directory stringByAppendingPathComponent:
    [NSString stringWithFormat:@"normalized-%@-%lu.wav", _token, (unsigned long)_paths.count]];
  _fd = open(path.fileSystemRepresentation, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0600);
  if (_fd < 0) { if (error) *error = TTAudioError(@"Cannot create an imported audio segment."); return NO; }
  [_paths addObject:path]; _segmentSamples = 0;
  uint8_t placeholder[44] = {0};
  return TTWrite(_fd, placeholder, sizeof(placeholder), error);
}
- (BOOL)closeSegment:(NSError **)error {
  if (_fd < 0) return YES;
  uint8_t header[44] = {0};
  memcpy(header, "RIFF", 4); TTLE(header + 4, 36 + _segmentSamples * 2, 4);
  memcpy(header + 8, "WAVEfmt ", 8); TTLE(header + 16, 16, 4);
  TTLE(header + 20, 1, 2); TTLE(header + 22, 1, 2); TTLE(header + 24, 16000, 4);
  TTLE(header + 28, 32000, 4); TTLE(header + 32, 2, 2); TTLE(header + 34, 16, 2);
  memcpy(header + 36, "data", 4); TTLE(header + 40, _segmentSamples * 2, 4);
  BOOL ok = lseek(_fd, 0, SEEK_SET) == 0 && TTWrite(_fd, header, sizeof(header), error);
  if (close(_fd) != 0) ok = NO;
  _fd = -1;
  if (!ok && error && !*error) *error = TTAudioError(@"Cannot finalize imported audio.");
  return ok;
}
- (BOOL)append:(const void *)bytes length:(NSUInteger)length error:(NSError **)error {
  if (length % 2 || _totalSamples + length / 2 > 16000ULL * 3600) {
    if (error) *error = TTAudioError(@"Audio exceeds the 60 minute limit or contains invalid PCM frames."); return NO;
  }
  const uint8_t *cursor = (const uint8_t *)bytes;
  while (length) {
    if (_fd < 0 && ![self openSegment:error]) return NO;
    NSUInteger take = (NSUInteger)MIN(length, (16000ULL * 180 - _segmentSamples) * 2);
    if (!TTWrite(_fd, cursor, take, error)) return NO;
    _totalSamples += take / 2; _segmentSamples += take / 2;
    cursor += take; length -= take;
    if (_segmentSamples == 16000ULL * 180 && ![self closeSegment:error]) return NO;
  }
  return YES;
}
- (BOOL)finish:(NSError **)error {
  if (!_totalSamples) { if (error) *error = TTAudioError(@"The selected audio contains no samples."); return NO; }
  return [self closeSegment:error];
}
- (BOOL)abort:(NSError **)error {
  if (_fd >= 0) { close(_fd); _fd = -1; }
  BOOL ok = YES;
  for (NSString *path in _paths) {
    NSError *cleanupError = nil;
    if (![NSFileManager.defaultManager removeItemAtPath:path error:&cleanupError] &&
        cleanupError.code != NSFileNoSuchFileError) ok = NO;
  }
  if (!ok && error) *error = TTAudioError(@"Could not remove partial imported audio.");
  return ok;
}
- (void)dealloc { if (_fd >= 0) close(_fd); }
@end

@interface TTAudioNormalizationOperation : NSObject
@property(nonatomic, copy) NSString *identifier;
@property(atomic) BOOL cancelled;
@property(nonatomic) NSMutableArray<NSDictionary *> *waiters;
@end
@implementation TTAudioNormalizationOperation
@end

@interface AudioNormalizerModule : NSObject <RCTBridgeModule, RCTInvalidating>
@end

@implementation AudioNormalizerModule {
  dispatch_queue_t _worker;
  TTAudioNormalizationOperation *_active;
}
RCT_EXPORT_MODULE(AudioNormalizer)
+ (BOOL)requiresMainQueueSetup { return NO; }
- (instancetype)init {
  if ((self = [super init])) _worker = dispatch_queue_create("com.taskthread.audio-normalizer", DISPATCH_QUEUE_SERIAL);
  return self;
}

- (NSString *)localPath:(NSString *)value error:(NSError **)error {
  NSString *path = value;
  if ([value hasPrefix:@"file://"]) {
    NSURL *url = [NSURL URLWithString:value];
    if (!url.isFileURL || url.host.length || url.query.length || url.fragment.length) path = nil;
    else path = url.path;
  }
  if (![path hasPrefix:@"/"] || [path rangeOfString:[NSString stringWithFormat:@"%C", (unichar)0]].location != NSNotFound) {
    if (error) *error = TTAudioError(@"Only absolute local audio file paths are supported."); return nil;
  }
  return [[path stringByStandardizingPath] stringByResolvingSymlinksInPath];
}

- (NSString *)outputDirectory:(NSString *)value error:(NSError **)error {
  NSString *path = [self localPath:value error:error];
  if (!path) return nil;
  NSMutableArray<NSString *> *roots = [NSMutableArray array];
  for (NSNumber *kind in @[@(NSDocumentDirectory), @(NSCachesDirectory), @(NSApplicationSupportDirectory)]) {
    for (NSString *root in NSSearchPathForDirectoriesInDomains((NSSearchPathDirectory)kind.unsignedIntegerValue, NSUserDomainMask, YES))
      [roots addObject:[[root stringByResolvingSymlinksInPath] stringByAppendingString:@"/"]];
  }
  [roots addObject:[[NSTemporaryDirectory() stringByResolvingSymlinksInPath] stringByAppendingString:@"/"]];
  BOOL owned = NO;
  for (NSString *root in roots) if ([path hasPrefix:root]) owned = YES;
  if (!owned) { if (error) *error = TTAudioError(@"Audio output must be inside app storage."); return nil; }
  if (![NSFileManager.defaultManager createDirectoryAtPath:path withIntermediateDirectories:YES attributes:nil error:error]) return nil;
  if (![[path stringByResolvingSymlinksInPath] isEqualToString:path]) {
    if (error) *error = TTAudioError(@"Audio output path changed."); return nil;
  }
  // Imported audio and recoverable source files are local, excluded from device/cloud backups.
  if (![[NSURL fileURLWithPath:path isDirectory:YES] setResourceValue:@YES forKey:NSURLIsExcludedFromBackupKey error:error]) return nil;
  return path;
}

RCT_EXPORT_METHOD(normalizeAudio:(NSString *)inputPath
                  outputDirectory:(NSString *)outputDirectory
                  operationId:(NSString *)operationId
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  if (!operationId.length || operationId.length > 200) { reject(@"E_AUDIO_ARGUMENT", @"A unique operation ID is required.", nil); return; }
  TTAudioNormalizationOperation *operation = [TTAudioNormalizationOperation new];
  operation.identifier = operationId; operation.waiters = [NSMutableArray array];
  @synchronized (self) {
    if (_active) { reject(@"E_AUDIO_BUSY", @"Another audio import is running.", nil); return; }
    _active = operation;
  }
  dispatch_async(_worker, ^{
    @autoreleasepool {
      NSError *error = nil;
      TTNormalizedWavWriter *writer = nil;
      @try {
        NSString *input = [self localPath:inputPath error:&error];
        NSDictionary *attributes = input ? [NSFileManager.defaultManager attributesOfItemAtPath:input error:&error] : nil;
        if (!error && (![attributes[NSFileType] isEqualToString:NSFileTypeRegular] ||
            ![NSFileManager.defaultManager isReadableFileAtPath:input])) error = TTAudioError(@"Audio must be a readable local file.");
        uint64_t size = [attributes[NSFileSize] unsignedLongLongValue];
        if (!error && (size == 0 || size > 256ULL * 1024 * 1024)) error = TTAudioError(@"Audio must be no larger than 256 MiB.");
        NSString *directory = !error ? [self outputDirectory:outputDirectory error:&error] : nil;
        if (!error && !operation.cancelled) {
          writer = [[TTNormalizedWavWriter alloc] initWithDirectory:directory];
          [self decode:[NSURL fileURLWithPath:input] writer:writer operation:operation error:&error];
          if (!error && !operation.cancelled) [writer finish:&error];
        }
      } @catch (NSException *exception) { error = TTAudioError(@"The platform could not decode this audio file."); }
      // Cancellation and publication share a lock; an old cancellation cannot delete a new result.
      @synchronized (self) {
        if (operation.cancelled && !error) error = TTAudioError(@"Audio import cancelled.");
        BOOL cleaned = YES;
        if (error) { NSError *cleanupError = nil; cleaned = [writer abort:&cleanupError]; if (writer && !cleaned) error = cleanupError; }
        if (_active == operation) _active = nil;
        if (error) reject(operation.cancelled ? @"E_AUDIO_CANCELLED" : @"E_AUDIO_NORMALIZE", error.localizedDescription, error);
        else resolve(@{@"segments": writer.paths, @"durationMs": @(writer.totalSamples * 1000.0 / 16000)});
        for (NSDictionary *waiter in operation.waiters) {
          if (writer && !cleaned) ((RCTPromiseRejectBlock)waiter[@"reject"])(@"E_AUDIO_CLEANUP", error.localizedDescription, error);
          else ((RCTPromiseResolveBlock)waiter[@"resolve"])(nil);
        }
      }
    }
  });
}

- (BOOL)decode:(NSURL *)url writer:(TTNormalizedWavWriter *)writer
    operation:(TTAudioNormalizationOperation *)operation error:(NSError **)error {
  // AVAudioFile + AVAudioConverter pull fixed buffers; no complete meeting lives in memory.
  AVAudioFile *file = [[AVAudioFile alloc] initForReading:url error:error];
  if (!file) return NO;
  AVAudioFormat *source = file.processingFormat;
  if (!isfinite(source.sampleRate) || source.sampleRate < 8000 || source.sampleRate > 192000 ||
      source.channelCount < 1 || source.channelCount > 8) {
    if (error) *error = TTAudioError(@"This source sample rate or channel count is unsupported."); return NO;
  }
  if (file.length < 1 || file.length / source.sampleRate > 3600) {
    if (error) *error = TTAudioError(@"Audio is empty or exceeds the 60 minute limit."); return NO;
  }
  AVAudioFormat *target = [[AVAudioFormat alloc] initWithCommonFormat:AVAudioPCMFormatInt16 sampleRate:16000 channels:1 interleaved:YES];
  AVAudioConverter *converter = [[AVAudioConverter alloc] initFromFormat:source toFormat:target];
  if (!converter) { if (error) *error = TTAudioError(@"This audio cannot be converted to mono PCM16."); return NO; }
  converter.sampleRateConverterQuality = AVAudioQualityHigh;
  AVAudioPCMBuffer *input = [[AVAudioPCMBuffer alloc] initWithPCMFormat:source frameCapacity:4096];
  AVAudioPCMBuffer *output = [[AVAudioPCMBuffer alloc] initWithPCMFormat:target frameCapacity:4096];
  if (!input || !output) { if (error) *error = TTAudioError(@"Cannot allocate audio conversion buffers."); return NO; }
  __block NSError *readError = nil;
  __block uint64_t sourceFrames = 0;
  NSUInteger emptyBuffers = 0;
  while (!operation.cancelled) {
    @autoreleasepool {
      NSError *conversionError = nil;
      AVAudioConverterOutputStatus status = [converter convertToBuffer:output error:&conversionError
        withInputFromBlock:^AVAudioBuffer *(AVAudioPacketCount requested, AVAudioConverterInputStatus *inputStatus) {
          if (operation.cancelled || readError) { *inputStatus = AVAudioConverterInputStatus_EndOfStream; return nil; }
          AVAudioFrameCount count = MIN((AVAudioFrameCount)requested, input.frameCapacity);
          if (![file readIntoBuffer:input frameCount:count error:&readError]) {
            *inputStatus = AVAudioConverterInputStatus_EndOfStream; return nil;
          }
          if (input.frameLength == 0) { *inputStatus = AVAudioConverterInputStatus_EndOfStream; return nil; }
          sourceFrames += input.frameLength;
          if (sourceFrames > source.sampleRate * 3600) {
            readError = TTAudioError(@"Audio exceeds the 60 minute limit.");
            *inputStatus = AVAudioConverterInputStatus_EndOfStream; return nil;
          }
          *inputStatus = AVAudioConverterInputStatus_HaveData;
          return input;
        }];
      if (readError || conversionError || status == AVAudioConverterOutputStatus_Error) {
        if (error) *error = readError ?: conversionError ?: TTAudioError(@"The platform could not decode this audio."); return NO;
      }
      if (operation.cancelled) return NO;
      const AudioStreamBasicDescription *actual = output.format.streamDescription;
      if (actual->mFormatID != kAudioFormatLinearPCM || actual->mSampleRate != 16000 ||
          actual->mChannelsPerFrame != 1 || actual->mBitsPerChannel != 16 || actual->mBytesPerFrame != 2 ||
          !(actual->mFormatFlags & kAudioFormatFlagIsSignedInteger) ||
          (actual->mFormatFlags & (kAudioFormatFlagIsFloat | kAudioFormatFlagIsBigEndian))) {
        if (error) *error = TTAudioError(@"The platform returned an unsupported PCM format."); return NO;
      }
      const AudioBufferList *buffers = output.audioBufferList;
      if (buffers->mNumberBuffers != 1 || buffers->mBuffers[0].mDataByteSize != output.frameLength * 2) {
        if (error) *error = TTAudioError(@"The platform returned invalid PCM framing."); return NO;
      }
      if (output.frameLength && ![writer append:buffers->mBuffers[0].mData length:buffers->mBuffers[0].mDataByteSize error:error]) return NO;
      emptyBuffers = output.frameLength ? 0 : emptyBuffers + 1;
      if (status == AVAudioConverterOutputStatus_EndOfStream) return YES;
      if (emptyBuffers > 16) { if (error) *error = TTAudioError(@"Audio decoder stopped making progress."); return NO; }
    }
  }
  return NO;
}

RCT_EXPORT_METHOD(cancelAudioNormalization:(NSString *)operationId
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  @synchronized (self) {
    if (!_active || ![_active.identifier isEqualToString:operationId]) { resolve(nil); return; }
    _active.cancelled = YES;
    [_active.waiters addObject:@{@"resolve": [resolve copy], @"reject": [reject copy]}];
  }
}
- (void)invalidate { @synchronized (self) { _active.cancelled = YES; } }
@end
