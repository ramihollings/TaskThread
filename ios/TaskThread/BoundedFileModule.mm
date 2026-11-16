#import <React/RCTBridgeModule.h>
#import <React/RCTInvalidating.h>
#import <fcntl.h>
#import <unistd.h>
#import <errno.h>
#import <math.h>
#import <sys/stat.h>

@interface TTBoundedCopyOperation : NSObject
@property(atomic) BOOL cancelled;
@end
@implementation TTBoundedCopyOperation
@end
@interface BoundedFileModule : NSObject <RCTBridgeModule, RCTInvalidating>
@end
@implementation BoundedFileModule {
  dispatch_queue_t _worker;
  NSMutableDictionary<NSString *, TTBoundedCopyOperation *> *_operations;
}
RCT_EXPORT_MODULE(BoundedFile)
+ (BOOL)requiresMainQueueSetup {return NO;}
- (instancetype)init {if ((self = [super init])) {_worker = dispatch_queue_create("com.taskthread.bounded-copy", DISPATCH_QUEUE_SERIAL); _operations = [NSMutableDictionary dictionary];} return self;}
RCT_EXPORT_METHOD(copyFile:(NSString *)source destination:(NSString *)destination maxBytes:(double)maxBytes operationId:(NSString *)operationId resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  if (!isfinite(maxBytes) || floor(maxBytes) != maxBytes || maxBytes < 1 || maxBytes > 256.0 * 1024 * 1024 || !operationId.length || operationId.length > 120) {reject(@"E_FILE_ARGUMENT", @"Invalid file import limits or identifier.", nil); return;}
  TTBoundedCopyOperation *operation = [TTBoundedCopyOperation new];
  @synchronized(self) {if (_operations.count >= 4 || _operations[operationId]) {reject(@"E_FILE_BUSY", @"Another file import is using this operation.", nil); return;} _operations[operationId] = operation;}
  dispatch_async(_worker, ^{@autoreleasepool {
    NSString *failure = nil;
    NSString *owned = nil;
    int input = -1, output = -1;
    BOOL scoped = NO;
    NSURL *sourceURL = nil;
    uint64_t total = 0;
    @try {
      sourceURL = [source hasPrefix:@"file://"] ? [NSURL URLWithString:source] : ([source hasPrefix:@"/"] ? [NSURL fileURLWithPath:source] : nil);
      if (!sourceURL.isFileURL || sourceURL.host.length || sourceURL.query.length || sourceURL.fragment.length) failure = @"Only a local file can be imported.";
      NSString *root = [NSSearchPathForDirectoriesInDomains(NSDocumentDirectory, NSUserDomainMask, YES).firstObject stringByResolvingSymlinksInPath];
      NSString *local = [[destination stringByStandardizingPath] stringByResolvingSymlinksInPath];
      BOOL allowed = [local hasPrefix:[[root stringByAppendingPathComponent:@"documents"] stringByAppendingString:@"/"]] || [local hasPrefix:[[root stringByAppendingPathComponent:@"meetings"] stringByAppendingString:@"/"]];
      if (![destination hasPrefix:@"/"] || !allowed) failure = @"Imported files must stay inside app-owned document or meeting storage.";
      if (!failure && !operation.cancelled) {
        scoped = [sourceURL startAccessingSecurityScopedResource];
        input = open(sourceURL.path.fileSystemRepresentation, O_RDONLY | O_NOFOLLOW);
        if (input < 0) failure = @"The source file could not be opened.";
        else {
          struct stat inputStat;
          if (fstat(input, &inputStat) != 0 || !S_ISREG(inputStat.st_mode)) {failure = @"The source must be a regular local file.";}
          if (!failure) {
          output = open(local.fileSystemRepresentation, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0600);
          if (output < 0) failure = @"The imported file could not be created.";
          else {
            owned = local;
            uint8_t buffer[65536];
            while (!operation.cancelled) {
              ssize_t count = read(input, buffer, sizeof(buffer));
              if (count < 0 && errno == EINTR) continue;
              if (count < 0) {failure = @"The source file could not be read."; break;}
              if (count == 0) break;
              total += count;
              if (total > (uint64_t)maxBytes) {failure = @"The file exceeds its import size limit."; break;}
              ssize_t offset = 0;
              while (offset < count && !operation.cancelled) {
                ssize_t written = write(output, buffer + offset, count - offset);
                if (written < 0 && errno == EINTR) continue;
                if (written <= 0) {failure = @"The imported file could not be written. Check free storage."; break;}
                offset += written;
              }
              if (failure) break;
            }
            if (!total && !failure) failure = @"The imported file is empty.";
            if (!failure && fsync(output) != 0) failure = @"The imported file could not be saved.";
          }
          }
        }
      }
    } @catch (NSException *exception) {failure = @"The file could not be imported.";}
    if (input >= 0) close(input);
    if (output >= 0 && close(output) != 0 && !failure) failure = @"The imported file could not be saved.";
    if (scoped) [sourceURL stopAccessingSecurityScopedResource];
    @synchronized(self) {
      if (operation.cancelled) failure = @"File import cancelled.";
      if (failure && owned && unlink(owned.fileSystemRepresentation) != 0 && errno != ENOENT) failure = @"Import failed and its partial file could not be removed. Free storage and retry.";
      [_operations removeObjectForKey:operationId];
      if (failure) reject(operation.cancelled ? @"E_FILE_CANCELLED" : @"E_FILE_COPY", failure, nil);
      else resolve(@(total));
    }
  }});
}
RCT_EXPORT_METHOD(cancelCopy:(NSString *)operationId resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {@synchronized(self) {_operations[operationId].cancelled = YES;} resolve(nil);}
- (void)invalidate {@synchronized(self) {for (TTBoundedCopyOperation *operation in _operations.allValues) operation.cancelled = YES;}}
@end
