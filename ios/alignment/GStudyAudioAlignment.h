#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN
/** Lazy, serialized, local-only analysis. An empty result preserves paragraph playback. */
@interface GStudyAudioAlignment : NSObject
+ (void)alignURL:(NSURL *)url checksum:(NSString *)checksum sentences:(NSString *)json completion:(void (^)(NSString *))completion;
@end
NS_ASSUME_NONNULL_END
