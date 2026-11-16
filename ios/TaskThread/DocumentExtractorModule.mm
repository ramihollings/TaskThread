#import <PDFKit/PDFKit.h>
#import <React/RCTBridgeModule.h>
#import <React/RCTInvalidating.h>

@interface DocumentExtractorModule : NSObject <RCTBridgeModule, RCTInvalidating>
@end
@implementation DocumentExtractorModule {
  dispatch_queue_t _worker;
  NSString *_active;
  BOOL _cancelled;
}
RCT_EXPORT_MODULE(DocumentExtractor)
+ (BOOL)requiresMainQueueSetup { return NO; }
- (instancetype)init {
  if ((self = [super init])) _worker = dispatch_queue_create("com.taskthread.documents", DISPATCH_QUEUE_SERIAL);
  return self;
}
RCT_EXPORT_METHOD(extractPdf:(NSString *)path operationId:(NSString *)operationId
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  if (operationId.length == 0 || operationId.length > 120) {reject(@"E_DOCUMENT_ARGUMENT", @"Invalid import identifier.", nil); return;}
  @synchronized(self) {
    if (_active) {reject(@"E_DOCUMENT_BUSY", @"Another PDF import is running.", nil); return;}
    _active = [operationId copy]; _cancelled = NO;
  }
  dispatch_async(_worker, ^{
    @autoreleasepool {
      NSString *failure = nil;
      NSMutableArray *pages = [NSMutableArray array];
      @try {
        NSString *root = [[NSSearchPathForDirectoriesInDomains(NSDocumentDirectory, NSUserDomainMask, YES).firstObject stringByAppendingPathComponent:@"documents"] stringByResolvingSymlinksInPath];
        NSString *local = [[path stringByStandardizingPath] stringByResolvingSymlinksInPath];
        NSDictionary *attributes = [NSFileManager.defaultManager attributesOfItemAtPath:local error:nil];
        unsigned long long size = [attributes[NSFileSize] unsignedLongLongValue];
        if (![path hasPrefix:@"/"] || ![local hasPrefix:[root stringByAppendingString:@"/"]] || ![attributes[NSFileType] isEqualToString:NSFileTypeRegular] || !size || size > 20ULL * 1024 * 1024) {
          failure = @"PDF must be a nonempty app-owned file no larger than 20 MiB.";
        } else {
          PDFDocument *document = [[PDFDocument alloc] initWithURL:[NSURL fileURLWithPath:local]];
          if (!document) failure = @"This PDF could not be read.";
          else if (document.isEncrypted || !document.allowsCopying) failure = @"Unlock this PDF and allow text extraction before importing it.";
          else if (document.pageCount == 0 || document.pageCount > 500) failure = @"PDFs must contain between 1 and 500 pages.";
          else {
            NSUInteger total = 0;
            for (NSUInteger page = 0; page < document.pageCount; page++) {
              @synchronized(self) {if (_cancelled) {failure = @"Document import cancelled."; break;}}
              NSString *text = [document pageAtIndex:page].string ?: @"";
              total += text.length;
              if (total > 1000000) {failure = @"PDF text exceeds the 1 million character limit. Split it into smaller files."; break;}
              [pages addObject:@{@"page": @(page + 1), @"text": text}];
            }
          }
        }
      } @catch (NSException *exception) {failure = @"This PDF could not be read.";}
      @synchronized(self) {
        if (_cancelled) failure = @"Document import cancelled.";
        if (failure) reject(_cancelled ? @"E_DOCUMENT_CANCELLED" : @"E_DOCUMENT_EXTRACT", failure, nil);
        else resolve(@{@"pages": pages});
        _active = nil;
      }
    }
  });
}
RCT_EXPORT_METHOD(cancelExtraction:(NSString *)operationId resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject) {
  @synchronized(self) {if ([_active isEqualToString:operationId]) _cancelled = YES;}
  resolve(nil);
}
- (void)invalidate {@synchronized(self) {_cancelled = YES;}}
@end
